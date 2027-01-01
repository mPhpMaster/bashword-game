import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { FlagReason, PackLanguage, REACTION_EMOJIS, ReactionEvent, RoomSettings } from '@bashword/shared';
import { DISCONNECT_DEBOUNCE_MS, DISCONNECT_GRACE_MS, RoomManager } from './roomManager.js';
import { projectRoomState } from './projector.js';
import { getPackSummaries } from './wordPacks.js';
import { isAllowedWikimediaImageUrl, lookupWord } from './wordLookup.js';
import { RedisRoomStore } from './redisStore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createBashwordServer(options: { serveStatic?: boolean } = {}) {
  const { serveStatic = true } = options;
  const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

  const app = express();
  app.use(cors());
  app.use(express.json());

  const redisUrl = (process.env.REDIS_URL || process.env.KV_URL || '').trim();
  const redisStore = redisUrl ? new RedisRoomStore(redisUrl) : undefined;

  app.get(['/api/health', '/.proxy/api/health'], (_req, res) => {
    res.json({ ok: true, app: 'bashword', redis: Boolean(redisStore), now: Date.now() });
  });

  app.get(['/api/packs', '/.proxy/api/packs'], (_req, res) => {
    res.json({ packs: getPackSummaries() });
  });

  // In-app word lookup (Wikipedia + Dictionary + AR/EN translation) — works seamlessly inside Discord Activity CSP!
  app.get(['/api/lookup', '/.proxy/api/lookup'], async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const ctx = typeof req.query.ctx === 'string' ? req.query.ctx.trim() : '';
    const strictCtx = req.query.strict === '1';
    if (!q || q.length > 64) {
      res.status(400).json({ error: 'INVALID_QUERY' });
      return;
    }
    try {
      const data = await lookupWord(q, ctx || undefined, strictCtx);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.json(data);
    } catch {
      res.status(500).json({ error: 'LOOKUP_FAILED' });
    }
  });

  // Strictly whitelisted Wikimedia thumbnail proxy so images render inside Discord Activity CSP
  app.get(['/api/lookup-image', '/.proxy/api/lookup-image'], async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    if (!rawUrl || !isAllowedWikimediaImageUrl(rawUrl)) {
      res.status(400).end();
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const imgRes = await fetch(rawUrl, {
        headers: { 'User-Agent': 'BashwordGame/1.2 (https://bashword-game.vercel.app)' },
        signal: controller.signal,
      });
      const ct = imgRes.headers.get('content-type') || '';
      if (!imgRes.ok || !ct.startsWith('image/')) {
        res.status(404).end();
        return;
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length > 1024 * 1024) {
        res.status(413).end();
        return;
      }
      res.setHeader('Content-Type', ct);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buf);
    } catch {
      res.status(502).end();
    } finally {
      clearTimeout(timer);
    }
  });

  // Discord Activity public config (exposes ONLY a valid numeric Snowflake Client ID, NEVER a secret)
  app.get(['/api/discord/config', '/.proxy/api/discord/config'], (_req, res) => {
    const rawId = (process.env.DISCORD_CLIENT_ID || process.env.VITE_DISCORD_CLIENT_ID || '').trim();
    const isValidSnowflake = /^\d{17,20}$/.test(rawId);
    res.json({
      clientId: isValidSnowflake ? rawId : '',
      configured: Boolean(isValidSnowflake && process.env.DISCORD_CLIENT_SECRET),
      ...(rawId && !isValidSnowflake ? { error: 'DISCORD_CLIENT_ID_MUST_BE_NUMERIC_SNOWFLAKE' } : {}),
    });
  });

  // Discord Activity OAuth2 code -> access_token exchange
  app.post(['/api/discord/token', '/.proxy/api/discord/token'], async (req, res) => {
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    const clientId = process.env.DISCORD_CLIENT_ID || process.env.VITE_DISCORD_CLIENT_ID || '';
    const clientSecret = process.env.DISCORD_CLIENT_SECRET || '';

    if (!code) {
      res.status(400).json({ error: 'MISSING_CODE' });
      return;
    }
    if (!clientId || !clientSecret) {
      res.status(500).json({ error: 'DISCORD_ENV_NOT_CONFIGURED' });
      return;
    }

    try {
      const body = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'authorization_code',
        code,
      });

      const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });

      const data = (await tokenRes.json()) as { access_token?: string; error?: string; error_description?: string };
      if (!tokenRes.ok || !data.access_token) {
        res.status(tokenRes.status || 400).json({
          error: data.error || 'DISCORD_TOKEN_EXCHANGE_FAILED',
          description: data.error_description,
        });
        return;
      }

      res.json({ access_token: data.access_token });
    } catch (err) {
      res.status(500).json({
        error: 'DISCORD_TOKEN_REQUEST_ERROR',
        message: err instanceof Error ? err.message : 'Unknown error',
      });
    }
  });

  if (serveStatic && fs.existsSync(CLIENT_DIST)) {
    app.get('/terms', (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'terms.html'));
    });
    app.get('/privacy', (_req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'privacy.html'));
    });
    app.use(express.static(CLIENT_DIST));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
    pingInterval: 10000,
    pingTimeout: 20000,
  });

  if (redisStore) {
    io.adapter(createAdapter(redisStore.adapterPub, redisStore.adapterSub));
  }

  const roomManager = new RoomManager(
    {
      onRoomUpdated: (room) => {
        for (const player of room.players) {
          if (player.connected && player.socketId) {
            const projected = projectRoomState(room, player.id);
            io.to(player.socketId).emit('room:state', projected);
          }
        }
      },
      onToast: (room, payload) => {
        for (const player of room.players) {
          if (player.connected && player.socketId) {
            io.to(player.socketId).emit('toast:notice', payload);
          }
        }
      },
      onPlayerKicked: (socketId, payload) => {
        io.to(socketId).emit('room:kicked', payload);
      },
    },
    true,
    1,
    DISCONNECT_GRACE_MS,
    redisStore,
    DISCONNECT_DEBOUNCE_MS
  );

  io.on('connection', (socket) => {
    socket.on(
      'room:create',
      (
        payload: { playerName: string; language?: PackLanguage; avatarEmoji?: string },
        ack?: (res: unknown) => void
      ) => {
        const { room, player } = roomManager.createRoom({
          socketId: socket.id,
          playerName: payload?.playerName || 'Host',
          language: payload?.language,
          avatarEmoji: payload?.avatarEmoji,
        });
        ack?.({
          ok: true,
          roomCode: room.code,
          playerId: player.id,
          reconnectToken: player.reconnectToken,
        });
      }
    );

    socket.on(
      'room:join_or_create_discord',
      async (
        payload: {
          instanceId: string;
          channelId?: string | null;
          discordUserId: string;
          playerName: string;
          avatarUrl?: string;
          language?: PackLanguage;
        },
        ack?: (res: unknown) => void
      ) => {
        if (payload?.instanceId) {
          await roomManager.ensureDiscordRoomLoaded(payload.instanceId);
        }
        const result = roomManager.joinOrCreateDiscordRoom({
          instanceId: payload?.instanceId || '',
          channelId: payload?.channelId,
          socketId: socket.id,
          discordUserId: payload?.discordUserId || '',
          playerName: payload?.playerName || 'Discord Player',
          avatarUrl: payload?.avatarUrl,
          language: payload?.language,
        });
        if (!result.ok) {
          ack?.(result);
          return;
        }
        ack?.({
          ok: true,
          roomCode: result.room.code,
          playerId: result.player.id,
          reconnectToken: result.player.reconnectToken,
          created: result.created,
        });
      }
    );

    socket.on(
      'room:create_solo',
      (
        payload: { playerName: string; language?: PackLanguage; avatarEmoji?: string; botCount?: number },
        ack?: (res: unknown) => void
      ) => {
        const { room, player } = roomManager.createRoom({
          socketId: socket.id,
          playerName: payload?.playerName || 'Host',
          language: payload?.language,
          avatarEmoji: payload?.avatarEmoji,
        });
        const count = Math.min(6, Math.max(2, Number(payload?.botCount) || 3));
        for (let i = 0; i < count; i++) {
          roomManager.addBot(room.code, player.id);
        }
        ack?.({
          ok: true,
          roomCode: room.code,
          playerId: player.id,
          reconnectToken: player.reconnectToken,
        });
      }
    );

    socket.on('room:add_bot', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.addBot(binding.roomCode, binding.playerId));
    });

    socket.on(
      'room:join',
      async (
        payload: {
          roomCode: string;
          playerName: string;
          reconnectToken?: string;
          avatarEmoji?: string;
        },
        ack?: (res: unknown) => void
      ) => {
        if (payload?.roomCode) {
          await roomManager.ensureRoomLoaded(payload.roomCode);
        }
        const result = roomManager.joinRoom({
          roomCode: payload?.roomCode || '',
          socketId: socket.id,
          playerName: payload?.playerName || '',
          reconnectToken: payload?.reconnectToken,
          avatarEmoji: payload?.avatarEmoji,
        });
        if (!result.ok) {
          ack?.(result);
          return;
        }
        ack?.({
          ok: true,
          roomCode: result.room.code,
          playerId: result.player.id,
          reconnectToken: result.player.reconnectToken,
        });
      }
    );

    socket.on(
      'room:settings:update',
      (patch: Partial<RoomSettings>, ack?: (res: unknown) => void) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(roomManager.updateSettings(binding.roomCode, binding.playerId, patch));
      }
    );

    socket.on(
      'room:pack:upload',
      (
        payload: { name: string; lang: 'ar' | 'en'; words: string[]; personalPackId?: string },
        ack?: (res: unknown) => void
      ) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(roomManager.addCustomPack(binding.roomCode, binding.playerId, payload));
      }
    );

    socket.on(
      'room:pack:remove',
      (payload: { packId: string }, ack?: (res: unknown) => void) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(roomManager.removeCustomPack(binding.roomCode, binding.playerId, payload?.packId || ''));
      }
    );

    socket.on(
      'room:check_session',
      async (payload: { roomCode: string; reconnectToken: string }, ack?: (res: unknown) => void) => {
        if (payload?.roomCode) {
          await roomManager.ensureRoomLoaded(payload.roomCode);
        }
        ack?.(
          roomManager.checkSession(payload?.roomCode || '', payload?.reconnectToken || '')
        );
      }
    );

    socket.on(
      'room:abandon_session',
      async (payload: { roomCode: string; reconnectToken: string }, ack?: (res: unknown) => void) => {
        if (payload?.roomCode) {
          await roomManager.ensureRoomLoaded(payload.roomCode);
        }
        ack?.(
          roomManager.abandonSession(payload?.roomCode || '', payload?.reconnectToken || '')
        );
      }
    );

    socket.on('room:leave', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: true });
      ack?.(roomManager.leaveRoom(binding.roomCode, binding.playerId));
    });

    socket.on('room:kick', (payload: { playerId: string }, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.kickPlayer(binding.roomCode, binding.playerId, payload.playerId));
    });

    socket.on('room:transfer_host', (payload: { playerId: string }, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.transferHost(binding.roomCode, binding.playerId, payload?.playerId || ''));
    });

    socket.on(
      'game:start',
      (payload: { recentlySeenWordIds?: string[] } | undefined, ack?: (res: unknown) => void) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(
          roomManager.startGame(
            binding.roomCode,
            binding.playerId,
            payload?.recentlySeenWordIds
          )
        );
      }
    );

    socket.on(
      'clue:submit',
      (payload: { text: string; slotIndex?: number }, ack?: (res: unknown) => void) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(
          roomManager.submitClue(
            binding.roomCode,
            binding.playerId,
            payload?.text ?? '',
            payload?.slotIndex ?? 0
          )
        );
      }
    );

    socket.on(
      'review:toggle_flag',
      (payload: { clueId: string; reason: FlagReason }, ack?: (res: unknown) => void) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(
          roomManager.toggleClueFlag(
            binding.roomCode,
            binding.playerId,
            payload.clueId,
            payload.reason || 'OTHER'
          )
        );
      }
    );

    socket.on('review:ready', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.markReviewReady(binding.roomCode, binding.playerId));
    });

    socket.on('guess:submit', (payload: { text: string }, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.submitGuess(binding.roomCode, binding.playerId, payload?.text ?? ''));
    });

    socket.on('guess:pass', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.passGuess(binding.roomCode, binding.playerId));
    });

    socket.on('guess:override_accept', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.overrideAcceptGuess(binding.roomCode, binding.playerId));
    });

    socket.on('round:next', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.nextRound(binding.roomCode, binding.playerId));
    });

    socket.on('round:vote_skip_word', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.toggleSkipWordVote(binding.roomCode, binding.playerId));
    });

    socket.on('game:end', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.endGame(binding.roomCode, binding.playerId));
    });

    socket.on('game:return_lobby', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.returnToLobby(binding.roomCode, binding.playerId));
    });

    socket.on('reaction:send', (payload: { emoji: string }) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return;
      const room = roomManager.getRoom(binding.roomCode);
      if (!room) return;
      const sender = room.players.find((p) => p.id === binding.playerId);
      if (!sender) return;

      const allowed: readonly string[] = REACTION_EMOJIS;
      if (!allowed.includes(payload?.emoji)) return;

      const event: ReactionEvent = {
        id: crypto.randomUUID(),
        playerId: sender.id,
        playerName: sender.name,
        emoji: payload.emoji,
        timestamp: Date.now(),
      };

      for (const p of room.players) {
        if (p.connected && p.socketId) {
          io.to(p.socketId).emit('reaction:broadcast', event);
        }
      }
    });

    socket.on('disconnect', () => {
      roomManager.handleDisconnect(socket.id);
    });
  });

  return { app, httpServer, io, roomManager };
}
