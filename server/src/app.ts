import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { FlagReason, PackLanguage, ReactionEvent, RoomSettings } from '@bashword/shared';
import { RoomManager } from './roomManager.js';
import { projectRoomState } from './projector.js';
import { getPackSummaries } from './wordPacks.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createBashwordServer(options: { serveStatic?: boolean } = {}) {
  const { serveStatic = true } = options;
  const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'bashword', now: Date.now() });
  });

  app.get('/api/packs', (_req, res) => {
    res.json({ packs: getPackSummaries() });
  });

  if (serveStatic && fs.existsSync(CLIENT_DIST)) {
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
  });

  const roomManager = new RoomManager({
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
  });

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
      (
        payload: {
          roomCode: string;
          playerName: string;
          reconnectToken?: string;
          avatarEmoji?: string;
        },
        ack?: (res: unknown) => void
      ) => {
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
        payload: { name: string; lang: 'ar' | 'en'; words: string[] },
        ack?: (res: unknown) => void
      ) => {
        const binding = roomManager.getSocketBinding(socket.id);
        if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
        ack?.(roomManager.addCustomPack(binding.roomCode, binding.playerId, payload));
      }
    );

    socket.on(
      'room:check_session',
      (payload: { roomCode: string; reconnectToken: string }, ack?: (res: unknown) => void) => {
        ack?.(
          roomManager.checkSession(payload?.roomCode || '', payload?.reconnectToken || '')
        );
      }
    );

    socket.on(
      'room:abandon_session',
      (payload: { roomCode: string; reconnectToken: string }, ack?: (res: unknown) => void) => {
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

    socket.on('game:start', (_payload: unknown, ack?: (res: unknown) => void) => {
      const binding = roomManager.getSocketBinding(socket.id);
      if (!binding) return ack?.({ ok: false, errorCode: 'NOT_IN_ROOM' });
      ack?.(roomManager.startGame(binding.roomCode, binding.playerId));
    });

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

      const allowed = ['💥', '😂', '😱', '👏', '🔥', '🤔'];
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
