import crypto from 'node:crypto';
import {
  AVATAR_COLORS,
  AVATAR_EMOJIS,
  ClueEntry,
  DEFAULT_ROOM_SETTINGS,
  evaluateClues,
  FlagReason,
  isGuessExactMatch,
  PackLanguage,
  RoomSettings,
  RoundOutcome,
  validateSingleClue,
  WordEntry,
} from '@bashword/shared';
import { RoomRecord, ServerPlayer } from './roomTypes.js';
import { buildWordPool, WordPackDefinition } from './wordPacks.js';
import { BOT_PROFILES, decideBotGuess, pickBotClue } from './botBrain.js';
import { deserializeRoom, RedisRoomStore, SerializedRoomRecord } from './redisStore.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 30 * 60 * 1000; // 30 minutes of inactivity
const ROUND_RESULT_TIMER_SEC = 12; // Auto-advance to next round so nobody gets stuck waiting
export const DISCONNECT_GRACE_MS = 60 * 1000; // 60 seconds per disconnected player to reconnect
export const DISCONNECT_DEBOUNCE_MS = 5000; // 5s silent grace before announcing disconnect (absorbs Vercel 300s WS recycles!)

export interface RoomEventCallbacks {
  onRoomUpdated: (room: RoomRecord) => void;
  onToast: (
    room: RoomRecord,
    payload: { type: 'info' | 'warning' | 'success'; code: string; messageAr: string; messageEn: string }
  ) => void;
  onPlayerKicked?: (
    socketId: string,
    payload: { messageAr: string; messageEn: string }
  ) => void;
}

export class RoomManager {
  private rooms = new Map<string, RoomRecord>();
  private discordInstanceIndex = new Map<string, string>(); // discordInstanceId -> roomCode
  private socketIndex = new Map<string, { roomCode: string; playerId: string }>();
  private callbacks: RoomEventCallbacks;
  private gcInterval: ReturnType<typeof setInterval> | null = null;
  private botDelayScale: number;
  private disconnectGraceMs: number;
  private disconnectDebounceMs: number;
  private redisStore?: RedisRoomStore;

  constructor(
    callbacks: RoomEventCallbacks,
    enableGc = true,
    botDelayScale = 1,
    disconnectGraceMs = DISCONNECT_GRACE_MS,
    redisStore?: RedisRoomStore,
    disconnectDebounceMs = 0
  ) {
    this.callbacks = callbacks;
    this.botDelayScale = botDelayScale;
    this.disconnectGraceMs = disconnectGraceMs;
    this.disconnectDebounceMs = disconnectDebounceMs;
    this.redisStore = redisStore;

    if (this.redisStore) {
      this.redisStore.onSync((msg) => {
        if (msg.type === 'updated') {
          this.applyRemoteSnapshot(msg.snapshot);
        } else if (msg.type === 'deleted') {
          this.applyRemoteDelete(msg.code, msg.discordInstanceId);
        }
      });
    }

    if (enableGc) {
      this.gcInterval = setInterval(() => this.cleanupIdleRooms(), 5 * 60 * 1000);
      this.gcInterval.unref?.();
    }
  }

  private applyRemoteSnapshot(snapshot: SerializedRoomRecord): void {
    const code = snapshot.code.toUpperCase();
    const existing = this.rooms.get(code);
    if (existing && existing.version >= snapshot.version) {
      return;
    }

    const hydrated = deserializeRoom(snapshot);

    if (existing) {
      // Preserve local timers only if phase & deadline are unchanged; clear stale timers otherwise
      const samePhaseAndDeadline =
        existing.phase === hydrated.phase && existing.phaseEndsAt === hydrated.phaseEndsAt;
      if (samePhaseAndDeadline) {
        hydrated.timerHandle = existing.timerHandle;
        hydrated.botTimers = existing.botTimers;
      } else {
        this.clearTimer(existing);
      }

      // Preserve local disconnect timers ONLY for players who are still offline
      const existingById = new Map(existing.players.map((p) => [p.id, p]));
      for (const p of hydrated.players) {
        const old = existingById.get(p.id);
        if (!old) continue;
        if (!p.connected && old.disconnectTimerHandle) {
          p.disconnectTimerHandle = old.disconnectTimerHandle;
        } else if (p.connected && old.disconnectTimerHandle) {
          clearTimeout(old.disconnectTimerHandle);
          old.disconnectTimerHandle = null;
        }
        // If player reconnected remotely on another instance, cancel any pending silent debounce timer
        if (old.disconnectDebounceHandle) {
          if (p.connected && p.socketId && p.socketId !== old.socketId) {
            clearTimeout(old.disconnectDebounceHandle);
            old.disconnectDebounceHandle = null;
          } else {
            p.disconnectDebounceHandle = old.disconnectDebounceHandle;
          }
        }
      }
      // Clear disconnect timers for any players removed remotely
      const newIds = new Set(hydrated.players.map((p) => p.id));
      for (const old of existing.players) {
        if (!newIds.has(old.id)) {
          if (old.disconnectTimerHandle) {
            clearTimeout(old.disconnectTimerHandle);
            old.disconnectTimerHandle = null;
          }
          if (old.disconnectDebounceHandle) {
            clearTimeout(old.disconnectDebounceHandle);
            old.disconnectDebounceHandle = null;
          }
        }
      }
    }

    this.rooms.set(code, hydrated);
    if (hydrated.discordInstanceId) {
      this.discordInstanceIndex.set(hydrated.discordInstanceId, code);
    }
  }

  private applyRemoteDelete(code: string, discordInstanceId?: string): void {
    const upper = code.toUpperCase();
    const existing = this.rooms.get(upper);
    if (existing) {
      this.clearTimer(existing);
      this.clearAllDisconnectTimers(existing);
      if (existing.discordInstanceId) {
        this.discordInstanceIndex.delete(existing.discordInstanceId);
      }
      this.rooms.delete(upper);
    }
    if (discordInstanceId) {
      this.discordInstanceIndex.delete(discordInstanceId);
    }
  }

  async ensureRoomLoaded(roomCode: string): Promise<RoomRecord | undefined> {
    const code = roomCode.trim().toUpperCase();
    if (!code) return undefined;
    if (!this.redisStore) return this.rooms.get(code);
    const snapshot = await this.redisStore.getRoom(code);
    if (snapshot) {
      this.applyRemoteSnapshot(snapshot);
    }
    return this.rooms.get(code);
  }

  async ensureDiscordRoomLoaded(instanceId: string): Promise<RoomRecord | undefined> {
    const clean = instanceId.trim();
    if (!clean) return undefined;
    if (!this.redisStore) {
      const code = this.discordInstanceIndex.get(clean);
      return code ? this.rooms.get(code) : undefined;
    }
    const remoteCode = await this.redisStore.getRoomCodeByDiscordInstance(clean);
    if (remoteCode) {
      this.discordInstanceIndex.set(clean, remoteCode);
      return this.ensureRoomLoaded(remoteCode);
    }
    const localCode = this.discordInstanceIndex.get(clean);
    return localCode ? this.ensureRoomLoaded(localCode) : undefined;
  }

  destroy(): void {
    if (this.gcInterval) clearInterval(this.gcInterval);
    for (const room of this.rooms.values()) {
      this.clearTimer(room);
      this.clearAllDisconnectTimers(room);
    }
    this.rooms.clear();
    this.discordInstanceIndex.clear();
    this.socketIndex.clear();
  }

  getRoom(code: string): RoomRecord | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  getSocketBinding(socketId: string): { roomCode: string; playerId: string } | undefined {
    return this.socketIndex.get(socketId);
  }

  private generateRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
  }

  private pickAvatar(existingCount: number): { color: string; emoji: string } {
    return {
      color: AVATAR_COLORS[existingCount % AVATAR_COLORS.length],
      emoji: AVATAR_EMOJIS[existingCount % AVATAR_EMOJIS.length],
    };
  }

  private touch(room: RoomRecord): void {
    room.lastActivityAt = Date.now();
  }

  private clearBotTimers(room: RoomRecord): void {
    for (const h of room.botTimers) {
      clearTimeout(h);
    }
    room.botTimers = [];
  }

  private clearTimer(room: RoomRecord): void {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    room.phaseEndsAt = null;
    this.clearBotTimers(room);
  }

  private clearPlayerDisconnectTimer(player: ServerPlayer): void {
    if (player.disconnectTimerHandle) {
      clearTimeout(player.disconnectTimerHandle);
      player.disconnectTimerHandle = null;
    }
    if (player.disconnectDebounceHandle) {
      clearTimeout(player.disconnectDebounceHandle);
      player.disconnectDebounceHandle = null;
    }
    player.disconnectedAt = null;
    player.reconnectDeadline = null;
  }

  private clearAllDisconnectTimers(room: RoomRecord): void {
    for (const p of room.players) {
      this.clearPlayerDisconnectTimer(p);
    }
  }

  private startPlayerDisconnectTimer(room: RoomRecord, player: ServerPlayer): void {
    this.clearPlayerDisconnectTimer(player);
    const now = Date.now();
    player.disconnectedAt = now;
    player.reconnectDeadline = now + this.disconnectGraceMs;
    player.disconnectTimerHandle = setTimeout(() => {
      player.disconnectTimerHandle = null;
      this.handleDisconnectTimeout(room.code, player.id);
    }, this.disconnectGraceMs);
    player.disconnectTimerHandle.unref?.();
  }

  private clearPauseState(room: RoomRecord): void {
    room.pausedForReconnect = false;
    room.pausedPhaseRemainingSec = null;
  }

  private shouldPauseForReconnect(room: RoomRecord): boolean {
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') return false;
    if (room.players.length < 2) return false;
    const connectedPlayers = room.players.filter((p) => p.connected);
    const connectedHumans = connectedPlayers.filter((p) => !p.isBot);
    return connectedPlayers.length < 2 || connectedHumans.length === 0;
  }

  private pauseForReconnectIfNeeded(room: RoomRecord): boolean {
    if (!this.shouldPauseForReconnect(room)) return false;
    if (!room.pausedForReconnect) {
      const remaining =
        room.phaseEndsAt !== null
          ? Math.max(1, Math.ceil((room.phaseEndsAt - Date.now()) / 1000))
          : null;
      this.clearTimer(room);
      room.pausedForReconnect = true;
      room.pausedPhaseRemainingSec = remaining;
    }
    return true;
  }

  private resumeFromReconnectPauseIfReady(room: RoomRecord): boolean {
    if (!room.pausedForReconnect) return false;
    if (this.shouldPauseForReconnect(room)) return false;

    const remaining = room.pausedPhaseRemainingSec;
    this.clearPauseState(room);

    if (room.phase === 'CLUE_SUBMISSION') {
      if (this.checkAutoAdvanceFromClueSubmission(room)) return true;
      const sec = remaining ?? room.settings.clueTimeSec;
      this.scheduleTimer(room, sec, () => {
        if (room.phase === 'CLUE_SUBMISSION') {
          this.transitionToReview(room);
        }
      });
      this.emitUpdate(room);
      this.scheduleBotActions(room);
      return true;
    }

    if (room.phase === 'BASH_REVIEW') {
      if (this.checkAutoAdvanceFromReview(room)) return true;
      const sec = remaining ?? room.settings.reviewTimeSec;
      this.scheduleTimer(room, sec, () => {
        if (room.phase === 'BASH_REVIEW') {
          this.transitionToGuessing(room);
        }
      });
      this.emitUpdate(room);
      this.scheduleBotActions(room);
      return true;
    }

    if (room.phase === 'GUESSING') {
      const sec = remaining ?? room.settings.guessTimeSec;
      this.scheduleTimer(room, sec, () => {
        if (room.phase === 'GUESSING') {
          this.finishRound(room, 'TIMEOUT');
        }
      });
      this.emitUpdate(room);
      this.scheduleBotActions(room);
      return true;
    }

    if (room.phase === 'ROUND_RESULT') {
      const sec = remaining !== null ? Math.max(3, remaining) : ROUND_RESULT_TIMER_SEC;
      this.scheduleTimer(room, sec, () => {
        if (room.phase === 'ROUND_RESULT') {
          this.advanceFromRoundResult(room);
        }
      });
      this.emitUpdate(room);
      return true;
    }

    this.emitUpdate(room);
    return true;
  }

  private endGameInsufficientPlayers(room: RoomRecord): void {
    this.clearTimer(room);
    this.clearPauseState(room);
    room.phase = 'GAME_OVER';
    this.callbacks.onToast(room, {
      type: 'warning',
      code: 'INSUFFICIENT_PLAYERS_ENDED',
      messageAr: 'لم يتبقَ سوى لاعب واحد — تم إنهاء اللعبة 🏁',
      messageEn: 'Only 1 player remains — game ended 🏁',
    });
    this.emitUpdate(room);
  }

  private handlePlayerRemovedMidMatch(room: RoomRecord, removedPlayerId: string): void {
    const anyHumanLeft = room.players.some((p) => !p.isBot);
    if (!anyHumanLeft) {
      this.clearTimer(room);
      this.clearAllDisconnectTimers(room);
      if (room.discordInstanceId) {
        this.discordInstanceIndex.delete(room.discordInstanceId);
      }
      this.rooms.delete(room.code);
      void this.redisStore?.deleteRoom(room.code, room.discordInstanceId);
      return;
    }

    if (room.phase !== 'LOBBY' && room.phase !== 'GAME_OVER') {
      // Only end the game when 1 (or 0) total players remain in the room
      if (room.players.length < 2) {
        this.endGameInsufficientPlayers(room);
        return;
      }

      // If other player(s) are currently inside their 60s reconnect grace window, pause instead of closing
      if (this.pauseForReconnectIfNeeded(room)) {
        this.emitUpdate(room);
        return;
      }

      if (
        room.currentRound &&
        room.currentRound.guesserId === removedPlayerId &&
        room.phase !== 'ROUND_RESULT'
      ) {
        this.clearPauseState(room);
        this.finishRound(room, 'PASSED');
        return;
      }

      if (room.pausedForReconnect && this.resumeFromReconnectPauseIfReady(room)) {
        return;
      }

      if (room.phase === 'CLUE_SUBMISSION') {
        if (this.checkAutoAdvanceFromClueSubmission(room)) return;
      } else if (room.phase === 'BASH_REVIEW') {
        if (this.checkAutoAdvanceFromReview(room)) return;
      }
    }

    this.emitUpdate(room);
  }

  private scheduleTimer(room: RoomRecord, seconds: number, onExpire: () => void): void {
    this.clearTimer(room);
    if (seconds <= 0) return;
    room.phaseEndsAt = Date.now() + seconds * 1000;
    room.timerHandle = setTimeout(() => {
      room.timerHandle = null;
      room.phaseEndsAt = null;
      onExpire();
    }, seconds * 1000);
    room.timerHandle.unref?.();
  }

  private emitUpdate(room: RoomRecord): void {
    this.touch(room);
    room.version = (room.version ?? 0) + 1;
    void this.redisStore?.saveRoom(room);
    this.callbacks.onRoomUpdated(room);
  }

  createRoom(params: {
    socketId: string;
    playerName: string;
    language?: PackLanguage;
    avatarEmoji?: string;
  }): { room: RoomRecord; player: ServerPlayer } {
    const code = this.generateRoomCode();
    const lang: PackLanguage = params.language ?? 'en';
    const defaultPacks =
      lang === 'ar'
        ? ['ar-classic', 'ar-culture']
        : lang === 'mixed'
        ? ['en-classic', 'en-pop', 'ar-classic', 'ar-culture']
        : ['en-classic', 'en-pop'];

    const playerId = crypto.randomUUID();
    const reconnectToken = crypto.randomBytes(16).toString('hex');
    const avatar = this.pickAvatar(0);

    const host: ServerPlayer = {
      id: playerId,
      name: params.playerName.trim().slice(0, 20) || 'Player 1',
      avatarColor: avatar.color,
      avatarEmoji: params.avatarEmoji || avatar.emoji,
      isHost: true,
      connected: true,
      socketId: params.socketId,
      reconnectToken,
      stats: {
        cluesSubmitted: 0,
        cluesSurvived: 0,
        cluesBashed: 0,
        guessesAttempted: 0,
        guessesCorrect: 0,
      },
    };

    const room: RoomRecord = {
      code,
      version: 0,
      phase: 'LOBBY',
      settings: {
        ...DEFAULT_ROOM_SETTINGS,
        language: lang,
        wordPackIds: defaultPacks,
      },
      players: [host],
      score: 0,
      streak: 0,
      bestStreak: 0,
      livesRemaining: DEFAULT_ROOM_SETTINGS.maxLives,
      roundsRemaining: DEFAULT_ROOM_SETTINGS.totalRounds,
      roundNumber: 0,
      guesserCursor: 0,
      phaseEndsAt: null,
      pausedForReconnect: false,
      pausedPhaseRemainingSec: null,
      currentRound: null,
      history: [],
      usedWordIds: new Set(),
      customPacks: [],
      timerHandle: null,
      botTimers: [],
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
    };

    this.rooms.set(code, room);
    this.socketIndex.set(params.socketId, { roomCode: code, playerId });
    this.emitUpdate(room);
    return { room, player: host };
  }

  /**
   * Discord Activity auto-host / auto-join:
   * First participant in a Discord Voice Channel Activity instance automatically creates & hosts the room;
   * every other participant in the same Activity instance joins the exact same room automatically!
   */
  joinOrCreateDiscordRoom(params: {
    instanceId: string;
    channelId?: string | null;
    socketId: string;
    discordUserId: string;
    playerName: string;
    avatarUrl?: string;
    language?: PackLanguage;
  }):
    | { ok: true; room: RoomRecord; player: ServerPlayer; created: boolean }
    | { ok: false; errorCode: string } {
    const instanceId = params.instanceId.trim();
    if (!instanceId) {
      return { ok: false, errorCode: 'INVALID_DISCORD_INSTANCE' };
    }

    const existingCode = this.discordInstanceIndex.get(instanceId);
    const existingRoom = existingCode ? this.rooms.get(existingCode) : undefined;

    if (!existingRoom) {
      const { room, player } = this.createRoom({
        socketId: params.socketId,
        playerName: params.playerName,
        language: params.language,
      });
      room.discordInstanceId = instanceId;
      room.discordChannelId = params.channelId ?? undefined;
      player.discordUserId = params.discordUserId;
      player.avatarUrl = params.avatarUrl;
      this.discordInstanceIndex.set(instanceId, room.code);
      this.emitUpdate(room);
      return { ok: true, room, player, created: true };
    }

    // Reconnect existing Discord user in the same Activity instance
    const existingPlayer = existingRoom.players.find(
      (p) => p.discordUserId && p.discordUserId === params.discordUserId
    );
    if (existingPlayer) {
      if (existingPlayer.socketId) {
        this.socketIndex.delete(existingPlayer.socketId);
      }
      const wasOffline = !existingPlayer.connected;
      this.clearPlayerDisconnectTimer(existingPlayer);
      existingPlayer.socketId = params.socketId;
      existingPlayer.connected = true;
      existingPlayer.avatarUrl = params.avatarUrl || existingPlayer.avatarUrl;
      if (params.playerName.trim()) {
        existingPlayer.name = params.playerName.trim().slice(0, 20);
      }
      // Ensure a connected human is host if no connected host exists
      if (!existingRoom.players.some((p) => !p.isBot && p.connected && p.isHost)) {
        for (const p of existingRoom.players) p.isHost = false;
        existingPlayer.isHost = true;
      }
      this.socketIndex.set(params.socketId, {
        roomCode: existingRoom.code,
        playerId: existingPlayer.id,
      });
      if (wasOffline) {
        this.callbacks.onToast(existingRoom, {
          type: 'success',
          code: 'PLAYER_RECONNECTED',
          messageAr: `عاد ${existingPlayer.name} للاتصال ✅`,
          messageEn: `${existingPlayer.name} reconnected ✅`,
        });
      }
      if (!this.resumeFromReconnectPauseIfReady(existingRoom)) {
        this.emitUpdate(existingRoom);
      }
      return { ok: true, room: existingRoom, player: existingPlayer, created: false };
    }

    // Join as new Discord participant in this Activity room
    const joined = this.joinRoom({
      roomCode: existingRoom.code,
      socketId: params.socketId,
      playerName: params.playerName,
    });
    if (!joined.ok) return joined;

    joined.player.discordUserId = params.discordUserId;
    joined.player.avatarUrl = params.avatarUrl;
    this.emitUpdate(joined.room);
    return { ok: true, room: joined.room, player: joined.player, created: false };
  }

  joinRoom(params: {
    roomCode: string;
    socketId: string;
    playerName: string;
    reconnectToken?: string;
    avatarEmoji?: string;
  }): { ok: true; room: RoomRecord; player: ServerPlayer } | { ok: false; errorCode: string } {
    const code = params.roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    }

    // Check reconnect token first
    if (params.reconnectToken) {
      const existing = room.players.find((p) => p.reconnectToken === params.reconnectToken);
      if (existing) {
        if (existing.socketId) {
          this.socketIndex.delete(existing.socketId);
        }
        const wasOffline = !existing.connected;
        this.clearPlayerDisconnectTimer(existing);
        existing.socketId = params.socketId;
        existing.connected = true;
        if (!room.players.some((p) => !p.isBot && p.connected && p.isHost)) {
          for (const p of room.players) p.isHost = false;
          existing.isHost = true;
        }
        this.socketIndex.set(params.socketId, { roomCode: code, playerId: existing.id });
        if (wasOffline) {
          this.callbacks.onToast(room, {
            type: 'success',
            code: 'PLAYER_RECONNECTED',
            messageAr: `عاد ${existing.name} للاتصال ✅`,
            messageEn: `${existing.name} reconnected ✅`,
          });
        }
        if (!this.resumeFromReconnectPauseIfReady(room)) {
          this.emitUpdate(room);
        }
        return { ok: true, room, player: existing };
      }
    }

    if (room.players.length >= 12) {
      return { ok: false, errorCode: 'ROOM_FULL' };
    }

    const cleanName = params.playerName.trim().slice(0, 20);
    if (!cleanName) {
      return { ok: false, errorCode: 'NAME_REQUIRED' };
    }

    // Prevent duplicate names by appending subtle suffix if taken
    let finalName = cleanName;
    let suffix = 2;
    while (room.players.some((p) => p.name.toLowerCase() === finalName.toLowerCase())) {
      finalName = `${cleanName} ${suffix++}`;
    }

    const avatar = this.pickAvatar(room.players.length);
    const player: ServerPlayer = {
      id: crypto.randomUUID(),
      name: finalName,
      avatarColor: avatar.color,
      avatarEmoji: params.avatarEmoji || avatar.emoji,
      isHost: room.players.every((p) => !p.connected),
      connected: true,
      socketId: params.socketId,
      reconnectToken: crypto.randomBytes(16).toString('hex'),
      stats: {
        cluesSubmitted: 0,
        cluesSurvived: 0,
        cluesBashed: 0,
        guessesAttempted: 0,
        guessesCorrect: 0,
      },
    };

    if (player.isHost) {
      for (const p of room.players) p.isHost = false;
    }

    room.players.push(player);
    this.socketIndex.set(params.socketId, { roomCode: code, playerId: player.id });
    if (!this.resumeFromReconnectPauseIfReady(room)) {
      this.emitUpdate(room);
    }
    return { ok: true, room, player };
  }

  handleDisconnect(socketId: string): void {
    const binding = this.socketIndex.get(socketId);
    if (!binding) return;
    this.socketIndex.delete(socketId);

    const room = this.rooms.get(binding.roomCode);
    if (!room) return;

    const player = room.players.find((p) => p.id === binding.playerId);
    if (!player) return;

    // If player already rebound to a newer socketId, ignore the stale socket's disconnect
    if (player.socketId && player.socketId !== socketId) {
      return;
    }

    if (this.disconnectDebounceMs > 0) {
      // Silent grace window (absorbs Vercel 300s WS recycles & brief Wi-Fi blips with zero UI disruption!)
      if (player.disconnectDebounceHandle) {
        clearTimeout(player.disconnectDebounceHandle);
      }
      player.disconnectDebounceHandle = setTimeout(() => {
        player.disconnectDebounceHandle = null;
        this.finalizeDisconnect(binding.roomCode, binding.playerId, socketId);
      }, this.disconnectDebounceMs);
      player.disconnectDebounceHandle.unref?.();
      return;
    }

    this.finalizeDisconnect(binding.roomCode, binding.playerId, socketId);
  }

  private finalizeDisconnect(roomCode: string, playerId: string, disconnectedSocketId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;

    const player = room.players.find((p) => p.id === playerId);
    if (!player) return;

    // Player already reconnected (locally or on another Vercel instance) during the silent debounce!
    if (player.connected && player.socketId && player.socketId !== disconnectedSocketId) {
      return;
    }

    player.connected = false;
    player.socketId = null;
    this.startPlayerDisconnectTimer(room, player);

    const graceSec = Math.max(1, Math.round(this.disconnectGraceMs / 1000));
    const isCurrentGuesser =
      room.phase !== 'LOBBY' &&
      room.phase !== 'GAME_OVER' &&
      room.currentRound?.guesserId === player.id;

    this.callbacks.onToast(room, {
      type: 'warning',
      code: 'PLAYER_DISCONNECTED',
      messageAr: isCurrentGuesser
        ? `انقطع اتصال المخمّن ${player.name} ⚠️ (لديه ${graceSec} ثانية للعودة)`
        : `انقطع اتصال ${player.name} ⚠️ (لديه ${graceSec} ثانية للعودة)`,
      messageEn: isCurrentGuesser
        ? `Guesser ${player.name} disconnected ⚠️ (${graceSec}s to reconnect)`
        : `${player.name} disconnected ⚠️ (${graceSec}s to reconnect)`,
    });

    // Host migration if host left (only transfer host to connected human players)
    if (player.isHost) {
      const nextHost = room.players.find((p) => !p.isBot && p.connected && p.id !== player.id);
      if (nextHost) {
        player.isHost = false;
        nextHost.isHost = true;
        this.callbacks.onToast(room, {
          type: 'info',
          code: 'HOST_MIGRATED',
          messageAr: `انتقلت قيادة الغرفة إلى ${nextHost.name} 👑`,
          messageEn: `${nextHost.name} is now the room host 👑`,
        });
      }
    }

    // Do NOT close the game on disconnect! If < 2 connected players remain while teammates
    // are inside their 60s grace window, pause the round timer and wait for them to return.
    if (this.pauseForReconnectIfNeeded(room)) {
      this.emitUpdate(room);
      return;
    }

    // If ≥ 2 connected players remain and all connected clue-givers already submitted, keep moving smoothly
    if (room.phase === 'CLUE_SUBMISSION') {
      if (this.checkAutoAdvanceFromClueSubmission(room)) return;
    } else if (room.phase === 'BASH_REVIEW') {
      if (this.checkAutoAdvanceFromReview(room)) return;
    }

    this.emitUpdate(room);
  }

  private handleDisconnectTimeout(roomCode: string, playerId: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;

    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return;

    const player = room.players[idx];
    if (player.connected) {
      this.clearPlayerDisconnectTimer(player);
      return;
    }

    room.players.splice(idx, 1);
    this.clearPlayerDisconnectTimer(player);

    // Ensure host is assigned if the timed-out player still held host
    if (player.isHost) {
      const nextHost =
        room.players.find((p) => !p.isBot && p.connected) ??
        room.players.find((p) => !p.isBot);
      if (nextHost) {
        nextHost.isHost = true;
        this.callbacks.onToast(room, {
          type: 'info',
          code: 'HOST_MIGRATED',
          messageAr: `انتقلت قيادة الغرفة إلى ${nextHost.name} 👑`,
          messageEn: `${nextHost.name} is now the room host 👑`,
        });
      }
    }

    if (room.players.some((p) => !p.isBot)) {
      const graceSec = Math.max(1, Math.round(this.disconnectGraceMs / 1000));
      this.callbacks.onToast(room, {
        type: 'warning',
        code: 'PLAYER_RECONNECT_TIMEOUT',
        messageAr: `انتهت مهلة عودة ${player.name} (${graceSec} ثانية) وتم إخراجه ⏱️`,
        messageEn: `${player.name} did not reconnect within ${graceSec}s and was removed ⏱️`,
      });
    }

    this.handlePlayerRemovedMidMatch(room, player.id);
  }

  checkSession(roomCode: string, reconnectToken: string): {
    exists: boolean;
    roomCode?: string;
    playerName?: string;
    phase?: string;
    playersCount?: number;
  } {
    const code = roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { exists: false };
    const player = room.players.find((p) => p.reconnectToken === reconnectToken);
    if (!player) return { exists: false };
    return {
      exists: true,
      roomCode: room.code,
      playerName: player.name,
      phase: room.phase,
      playersCount: room.players.length,
    };
  }

  abandonSession(roomCode: string, reconnectToken: string): { ok: boolean } {
    const code = roomCode.trim().toUpperCase();
    const room = this.rooms.get(code);
    if (!room) return { ok: true };
    const player = room.players.find((p) => p.reconnectToken === reconnectToken);
    if (!player) return { ok: true };
    this.leaveRoom(room.code, player.id);
    return { ok: true };
  }

  leaveRoom(roomCode: string, playerId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const idx = room.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { ok: false, errorCode: 'PLAYER_NOT_FOUND' };

    const [removed] = room.players.splice(idx, 1);
    this.clearPlayerDisconnectTimer(removed);
    if (removed.socketId) {
      this.socketIndex.delete(removed.socketId);
    }

    // Transfer host to another connected human player if host left
    if (removed.isHost) {
      const nextHost =
        room.players.find((p) => !p.isBot && p.connected) ??
        room.players.find((p) => !p.isBot);
      if (nextHost) {
        nextHost.isHost = true;
      }
    }

    if (room.players.some((p) => !p.isBot)) {
      this.callbacks.onToast(room, {
        type: 'info',
        code: 'PLAYER_LEFT',
        messageAr: `غادر ${removed.name} الغرفة 👋`,
        messageEn: `${removed.name} left the room 👋`,
      });
    }

    this.handlePlayerRemovedMidMatch(room, playerId);
    return { ok: true };
  }

  kickPlayer(roomCode: string, requesterId: string, targetPlayerId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };
    if (requesterId === targetPlayerId) return { ok: false, errorCode: 'CANNOT_KICK_SELF' };

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) return { ok: false, errorCode: 'PLAYER_NOT_FOUND' };

    const [removed] = room.players.splice(idx, 1);
    this.clearPlayerDisconnectTimer(removed);
    const removedSocketId = removed.socketId;
    if (removedSocketId) {
      this.socketIndex.delete(removedSocketId);
      this.callbacks.onPlayerKicked?.(removedSocketId, {
        messageAr: 'تم طردك من الغرفة من قِبل قائد الروم 🚫',
        messageEn: 'You were kicked from the room by the host 🚫',
      });
    }

    this.callbacks.onToast(room, {
      type: 'warning',
      code: 'PLAYER_KICKED',
      messageAr: `تم طرد ${removed.name} من الغرفة 🚫`,
      messageEn: `${removed.name} was kicked from the room 🚫`,
    });

    this.handlePlayerRemovedMidMatch(room, targetPlayerId);
    return { ok: true };
  }

  transferHost(
    roomCode: string,
    requesterId: string,
    targetPlayerId: string
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };
    if (requesterId === targetPlayerId) return { ok: false, errorCode: 'ALREADY_HOST' };

    const target = room.players.find((p) => p.id === targetPlayerId);
    if (!target) return { ok: false, errorCode: 'PLAYER_NOT_FOUND' };
    if (target.isBot) return { ok: false, errorCode: 'CANNOT_TRANSFER_TO_BOT' };
    if (!target.connected) return { ok: false, errorCode: 'PLAYER_OFFLINE' };

    for (const p of room.players) p.isHost = false;
    target.isHost = true;

    this.callbacks.onToast(room, {
      type: 'info',
      code: 'HOST_TRANSFERRED',
      messageAr: `نقل ${requester.name} قيادة الغرفة إلى ${target.name} 👑`,
      messageEn: `${requester.name} transferred room host to ${target.name} 👑`,
    });

    this.emitUpdate(room);
    return { ok: true };
  }

  addBot(roomCode: string, requesterId: string): { ok: boolean; errorCode?: string; botId?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };
    if (room.phase !== 'LOBBY') return { ok: false, errorCode: 'NOT_IN_LOBBY' };
    if (room.players.length >= 12) return { ok: false, errorCode: 'ROOM_FULL' };

    const existingBots = room.players.filter((p) => p.isBot).length;
    const profile = BOT_PROFILES[existingBots % BOT_PROFILES.length];
    const baseName = room.settings.language === 'en' ? profile.nameEn : profile.nameAr;

    let finalName = baseName;
    let suffix = 2;
    while (room.players.some((p) => p.name.toLowerCase() === finalName.toLowerCase())) {
      finalName = `${baseName} ${suffix++}`;
    }

    const bot: ServerPlayer = {
      id: `bot-${crypto.randomUUID()}`,
      name: finalName,
      avatarColor: profile.color,
      avatarEmoji: profile.emoji,
      isHost: false,
      isBot: true,
      botPersonality: profile.personality,
      connected: true,
      socketId: null,
      reconnectToken: '',
      stats: {
        cluesSubmitted: 0,
        cluesSurvived: 0,
        cluesBashed: 0,
        guessesAttempted: 0,
        guessesCorrect: 0,
      },
    };

    room.players.push(bot);
    this.emitUpdate(room);
    return { ok: true, botId: bot.id };
  }

  updateSettings(
    roomCode: string,
    requesterId: string,
    patch: Partial<RoomSettings>
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };
    if (room.phase !== 'LOBBY') return { ok: false, errorCode: 'NOT_IN_LOBBY' };

    const merged: RoomSettings = {
      ...room.settings,
      ...patch,
    };

    // Clamp sane values
    const validDiff = ['all', 'easy', 'medium', 'hard'] as const;
    if (!validDiff.includes(merged.difficulty)) {
      merged.difficulty = 'all';
    }
    merged.totalRounds = Math.min(30, Math.max(3, Math.floor(merged.totalRounds || 10)));
    merged.maxLives = Math.min(10, Math.max(1, Math.floor(merged.maxLives || 3)));
    merged.clueTimeSec = Math.min(180, Math.max(0, Math.floor(merged.clueTimeSec ?? 45)));
    merged.reviewTimeSec = Math.min(90, Math.max(0, Math.floor(merged.reviewTimeSec ?? 25)));
    merged.guessTimeSec = Math.min(180, Math.max(0, Math.floor(merged.guessTimeSec ?? 60)));
    merged.maxBashRefills = Math.min(5, Math.max(1, Math.floor(merged.maxBashRefills ?? 2)));
    merged.cluesPerPlayer = Math.min(5, Math.max(0, Math.floor(merged.cluesPerPlayer ?? 0)));

    // Apply blitz defaults when switching to blitz mode
    if (patch.mode === 'blitz' && room.settings.mode !== 'blitz') {
      merged.clueTimeSec = 20;
      merged.reviewTimeSec = 15;
      merged.guessTimeSec = 20;
    }

    // Auto-select all packs for the chosen language when language changes and wordPackIds wasn't explicitly set
    if (patch.language && patch.language !== room.settings.language && !patch.wordPackIds) {
      merged.wordPackIds =
        patch.language === 'ar'
          ? ['ar-classic', 'ar-culture']
          : patch.language === 'mixed'
          ? ['en-classic', 'en-pop', 'ar-classic', 'ar-culture']
          : ['en-classic', 'en-pop'];
    }

    room.settings = merged;
    room.roundsRemaining = merged.totalRounds;
    room.livesRemaining = merged.maxLives;
    this.emitUpdate(room);
    return { ok: true };
  }

  addCustomPack(
    roomCode: string,
    requesterId: string,
    params: { name: string; lang: 'ar' | 'en'; words: string[]; personalPackId?: string }
  ): { ok: boolean; errorCode?: string; packId?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester) return { ok: false, errorCode: 'PLAYER_NOT_FOUND' };
    if (room.phase !== 'LOBBY') return { ok: false, errorCode: 'NOT_IN_LOBBY' };

    const cleanedWords = Array.from(
      new Set(
        params.words
          .map((w) => w.trim())
          .filter((w) => w.length >= 2 && w.length <= 32)
      )
    ).slice(0, 200);

    if (cleanedWords.length < 3) {
      return { ok: false, errorCode: 'NEED_AT_LEAST_3_WORDS' };
    }

    const personalPackId = params.personalPackId?.trim().slice(0, 64) || undefined;
    const existingIdx = personalPackId
      ? room.customPacks.findIndex(
          (p) => p.ownerId === requester.id && p.personalPackId === personalPackId
        )
      : -1;

    if (existingIdx === -1 && room.customPacks.length >= 24) {
      return { ok: false, errorCode: 'TOO_MANY_CUSTOM_PACKS' };
    }

    const packId =
      existingIdx >= 0
        ? room.customPacks[existingIdx].id
        : `custom-${crypto.randomBytes(3).toString('hex')}`;
    const packName = params.name.trim().slice(0, 30) || 'Custom Pack';
    const def: WordPackDefinition = {
      id: packId,
      nameAr: packName,
      nameEn: packName,
      descriptionAr: `حزمة ${requester.name} (${cleanedWords.length} كلمة)`,
      descriptionEn: `${requester.name}'s pack (${cleanedWords.length} words)`,
      lang: params.lang,
      ownerId: requester.id,
      ownerName: requester.name,
      personalPackId,
      words: cleanedWords.map((word, idx) => ({
        id: `${packId}-${idx + 1}`,
        word,
        lang: params.lang,
        category: packName,
        packName,
        difficulty: 'medium',
      })),
    };

    if (existingIdx >= 0) {
      room.customPacks[existingIdx] = def;
    } else {
      room.customPacks.push(def);
    }

    // Auto-select the newly added custom pack so it's immediately ready to play
    room.settings.wordPackIds = Array.from(new Set([...room.settings.wordPackIds, packId]));
    this.emitUpdate(room);
    return { ok: true, packId };
  }

  removeCustomPack(
    roomCode: string,
    requesterId: string,
    packId: string
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester) return { ok: false, errorCode: 'PLAYER_NOT_FOUND' };
    if (room.phase !== 'LOBBY') return { ok: false, errorCode: 'NOT_IN_LOBBY' };

    const idx = room.customPacks.findIndex((p) => p.id === packId);
    if (idx === -1) return { ok: false, errorCode: 'PACK_NOT_FOUND' };

    const pack = room.customPacks[idx];
    if (!requester.isHost && pack.ownerId !== requester.id) {
      return { ok: false, errorCode: 'FORBIDDEN' };
    }

    room.customPacks.splice(idx, 1);
    const nextIds = room.settings.wordPackIds.filter((id) => id !== packId);
    if (nextIds.length === 0) {
      room.settings.wordPackIds =
        room.settings.language === 'ar'
          ? ['ar-classic', 'ar-culture']
          : room.settings.language === 'mixed'
          ? ['en-classic', 'en-pop', 'ar-classic', 'ar-culture']
          : ['en-classic', 'en-pop'];
    } else {
      room.settings.wordPackIds = nextIds;
    }

    this.emitUpdate(room);
    return { ok: true };
  }

  startGame(
    roomCode: string,
    requesterId: string,
    recentlySeenWordIds?: string[]
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };

    const activePlayers = room.players.filter((p) => p.connected);
    if (activePlayers.length < 2) {
      return { ok: false, errorCode: 'MIN_2_PLAYERS' };
    }

    // Seed cross-session recently seen words so new rooms/restarts don't repeat recent words
    if (Array.isArray(recentlySeenWordIds)) {
      for (const wid of recentlySeenWordIds.slice(-400)) {
        if (typeof wid === 'string' && wid) {
          room.usedWordIds.add(wid);
        }
      }
    }

    // Reset match state
    room.score = 0;
    room.streak = 0;
    room.bestStreak = 0;
    room.roundNumber = 0;
    room.guesserCursor = 0;
    room.roundsRemaining = room.settings.totalRounds;
    room.livesRemaining = room.settings.maxLives;
    room.history = [];
    for (const p of room.players) {
      p.stats = {
        cluesSubmitted: 0,
        cluesSurvived: 0,
        cluesBashed: 0,
        guessesAttempted: 0,
        guessesCorrect: 0,
      };
    }

    this.startNextRound(room);
    return { ok: true };
  }

  private drawSecretWord(room: RoomRecord): WordEntry {
    const pool = buildWordPool(
      room.settings.wordPackIds,
      room.settings.language,
      room.customPacks,
      room.settings.difficulty ?? 'all'
    );
    let candidates = pool.filter((w) => !room.usedWordIds.has(w.id));
    if (candidates.length === 0) {
      // Only clear IDs belonging to the current pool so we cycle cleanly through everything
      for (const w of pool) room.usedWordIds.delete(w.id);
      candidates = pool;
    }
    // Cryptographically uniform random pick from remaining unseen candidates
    const picked = candidates[crypto.randomInt(candidates.length)];
    room.usedWordIds.add(picked.id);
    return picked;
  }

  private getActiveClueGivers(room: RoomRecord): ServerPlayer[] {
    if (!room.currentRound) return [];
    return room.players.filter(
      (p) => p.connected && p.id !== room.currentRound!.guesserId
    );
  }

  private startNextRound(room: RoomRecord): void {
    this.clearTimer(room);
    if (room.players.length < 2) {
      this.endGameInsufficientPlayers(room);
      return;
    }
    const activePlayers = room.players.filter((p) => p.connected);
    if (activePlayers.length < 2) {
      // Teammates are temporarily disconnected inside their 60s reconnect window — pause instead of ending
      room.pausedForReconnect = true;
      room.pausedPhaseRemainingSec = 3;
      this.emitUpdate(room);
      return;
    }
    this.clearPauseState(room);

    const guesser = activePlayers[room.guesserCursor % activePlayers.length];
    room.guesserCursor += 1;
    room.roundNumber += 1;

    const secretWord = this.drawSecretWord(room);
    const clueGiversCount = activePlayers.length - 1;
    const cluesPerGiver =
      room.settings.cluesPerPlayer > 0
        ? room.settings.cluesPerPlayer
        : clueGiversCount <= 2 && room.settings.allowTwoCluesForThreePlayers
        ? 2
        : 1;

    room.currentRound = {
      roundNumber: room.roundNumber,
      guesserId: guesser.id,
      secretWord,
      cluesPerGiver,
      clues: [],
      previousBashedClues: [],
      refillRound: 0,
      pendingRefillSlots: [],
      reviewReadyIds: [],
      skipWordVotes: [],
      overrideAcceptedBy: [],
      pointsAwarded: 0,
      penaltyRoundsLost: 0,
      reclueUsed: false,
    };

    room.phase = 'CLUE_SUBMISSION';
    this.scheduleTimer(room, room.settings.clueTimeSec, () => {
      if (room.phase === 'CLUE_SUBMISSION') {
        this.transitionToReview(room);
      }
    });
    this.emitUpdate(room);
    this.scheduleBotActions(room);
  }

  submitClue(
    roomCode: string,
    playerId: string,
    rawText: string,
    slotIndex = 0
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'CLUE_SUBMISSION') return { ok: false, errorCode: 'WRONG_PHASE' };

    const round = room.currentRound;
    if (playerId === round.guesserId) return { ok: false, errorCode: 'GUESSER_CANNOT_CLUE' };
    if (slotIndex < 0 || slotIndex >= round.cluesPerGiver) {
      return { ok: false, errorCode: 'INVALID_SLOT' };
    }

    // During a refill round, only players/slots whose previous clue crashed may submit replacements
    if (round.pendingRefillSlots.length > 0) {
      const isPending = round.pendingRefillSlots.some(
        (s) => s.playerId === playerId && s.slotIndex === slotIndex
      );
      if (!isPending) {
        return { ok: false, errorCode: 'SLOT_ALREADY_LOCKED' };
      }
    }

    const ownOtherKeys = round.clues
      .filter((c) => c.playerId === playerId && c.slotIndex !== slotIndex)
      .map((c) => c.normalizedKey);
    const bannedKeys = round.previousBashedClues.map((c) => c.normalizedKey);

    const validation = validateSingleClue(rawText, round.secretWord, ownOtherKeys, bannedKeys);
    if (!validation.ok) {
      return { ok: false, errorCode: validation.errorCode };
    }

    const existingIdx = round.clues.findIndex(
      (c) => c.playerId === playerId && c.slotIndex === slotIndex
    );

    const entry: ClueEntry = {
      id: existingIdx >= 0 ? round.clues[existingIdx].id : crypto.randomUUID(),
      playerId,
      slotIndex,
      rawText: validation.cleanedText,
      normalizedKey: validation.normalizedKey,
      status: 'VALID',
      warnings: [],
      flagVotes: {},
    };

    if (existingIdx >= 0) {
      round.clues[existingIdx] = entry;
    } else {
      round.clues.push(entry);
    }

    if (!this.checkAutoAdvanceFromClueSubmission(room)) {
      this.emitUpdate(room);
    }
    return { ok: true };
  }

  toggleSkipWordVote(
    roomCode: string,
    playerId: string
  ): { ok: boolean; changed?: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'CLUE_SUBMISSION') return { ok: false, errorCode: 'WRONG_PHASE' };

    const round = room.currentRound;
    if (playerId === round.guesserId) return { ok: false, errorCode: 'GUESSER_FORBIDDEN' };

    const humanGivers = this.getActiveClueGivers(room).filter((p) => !p.isBot);
    if (!humanGivers.some((p) => p.id === playerId)) {
      return { ok: false, errorCode: 'PLAYER_NOT_FOUND' };
    }

    if (!Array.isArray(round.skipWordVotes)) round.skipWordVotes = [];

    if (round.skipWordVotes.includes(playerId)) {
      round.skipWordVotes = round.skipWordVotes.filter((id) => id !== playerId);
      this.emitUpdate(room);
      return { ok: true, changed: false };
    }

    round.skipWordVotes.push(playerId);

    // Count only votes from currently connected human clue-givers
    const activeIds = new Set(humanGivers.map((p) => p.id));
    round.skipWordVotes = round.skipWordVotes.filter((id) => activeIds.has(id));
    const majorityThreshold = Math.floor(humanGivers.length / 2) + 1;

    if (round.skipWordVotes.length >= majorityThreshold) {
      const nextWord = this.drawSecretWord(room);
      round.secretWord = nextWord;
      round.clues = [];
      round.previousBashedClues = [];
      round.refillRound = 0;
      round.pendingRefillSlots = [];
      round.reviewReadyIds = [];
      round.skipWordVotes = [];
      round.reclueUsed = false;

      this.scheduleTimer(room, room.settings.clueTimeSec, () => {
        if (room.phase === 'CLUE_SUBMISSION') {
          this.transitionToReview(room);
        }
      });

      this.callbacks.onToast(room, {
        type: 'info',
        code: 'SECRET_WORD_CHANGED',
        messageAr: 'صوّت أغلب اللاعبين على تغيير الكلمة السرية — كلمة جديدة الآن! 🔄',
        messageEn: 'Majority voted to change the secret word — fresh word drawn! 🔄',
      });

      this.emitUpdate(room);
      this.scheduleBotActions(room);
      return { ok: true, changed: true };
    }

    this.emitUpdate(room);
    return { ok: true, changed: false };
  }

  private checkAutoAdvanceFromClueSubmission(room: RoomRecord): boolean {
    if (!room.currentRound || room.phase !== 'CLUE_SUBMISSION') return false;
    const round = room.currentRound;
    const givers = this.getActiveClueGivers(room);
    if (givers.length === 0) return false;

    if (round.pendingRefillSlots.length > 0) {
      const connectedIds = new Set(givers.map((g) => g.id));
      const activePending = round.pendingRefillSlots.filter((s) => connectedIds.has(s.playerId));
      const allReplaced = activePending.every((slot) =>
        round.clues.some((c) => c.playerId === slot.playerId && c.slotIndex === slot.slotIndex)
      );
      if (allReplaced) {
        this.transitionToReview(room);
        return true;
      }
      return false;
    }

    const allDone = givers.every((giver) => {
      const count = round.clues.filter((c) => c.playerId === giver.id).length;
      return count >= round.cluesPerGiver;
    });

    if (allDone) {
      this.transitionToReview(room);
      return true;
    }
    return false;
  }

  private transitionToReview(room: RoomRecord): void {
    if (!room.currentRound) return;
    this.clearTimer(room);
    const round = room.currentRound;
    const activeGivers = this.getActiveClueGivers(room).length;

    round.clues = evaluateClues(round.clues, round.secretWord, Math.max(1, activeGivers));
    round.reviewReadyIds = [];

    // If nobody submitted any clue, or in 2-player mode (1 clue-giver), skip peer review straight to guessing
    if (round.clues.length === 0 || activeGivers <= 1) {
      this.transitionToGuessing(room);
      return;
    }

    room.phase = 'BASH_REVIEW';
    this.scheduleTimer(room, room.settings.reviewTimeSec, () => {
      if (room.phase === 'BASH_REVIEW') {
        this.transitionToGuessing(room);
      }
    });
    this.emitUpdate(room);
    this.scheduleBotActions(room);
  }

  toggleClueFlag(
    roomCode: string,
    playerId: string,
    clueId: string,
    reason: FlagReason
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'BASH_REVIEW') return { ok: false, errorCode: 'WRONG_PHASE' };
    if (playerId === room.currentRound.guesserId) {
      return { ok: false, errorCode: 'GUESSER_FORBIDDEN' };
    }

    const round = room.currentRound;
    const clue = round.clues.find((c) => c.id === clueId);
    if (!clue) return { ok: false, errorCode: 'CLUE_NOT_FOUND' };
    if (clue.status === 'AUTO_BASHED') return { ok: true }; // Already auto-bashed

    if (clue.flagVotes[playerId] === reason) {
      delete clue.flagVotes[playerId];
    } else {
      clue.flagVotes[playerId] = reason;
    }

    const activeGivers = this.getActiveClueGivers(room).length;
    round.clues = evaluateClues(round.clues, round.secretWord, Math.max(1, activeGivers));
    this.emitUpdate(room);
    return { ok: true };
  }

  markReviewReady(roomCode: string, playerId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'BASH_REVIEW') return { ok: false, errorCode: 'WRONG_PHASE' };
    if (playerId === room.currentRound.guesserId) {
      return { ok: false, errorCode: 'GUESSER_FORBIDDEN' };
    }

    const round = room.currentRound;
    if (round.reviewReadyIds.includes(playerId)) {
      round.reviewReadyIds = round.reviewReadyIds.filter((id) => id !== playerId);
    } else {
      round.reviewReadyIds.push(playerId);
    }

    if (!this.checkAutoAdvanceFromReview(room)) {
      this.emitUpdate(room);
    }
    return { ok: true };
  }

  private checkAutoAdvanceFromReview(room: RoomRecord): boolean {
    if (!room.currentRound || room.phase !== 'BASH_REVIEW') return false;
    const round = room.currentRound;
    const givers = this.getActiveClueGivers(room);
    if (givers.length === 0) return false;

    const allReady = givers.every((g) => round.reviewReadyIds.includes(g.id));
    if (allReady) {
      this.transitionToGuessing(room);
      return true;
    }
    return false;
  }

  private transitionToGuessing(room: RoomRecord): void {
    if (!room.currentRound) return;
    this.clearTimer(room);
    const round = room.currentRound;
    const activeGiversList = this.getActiveClueGivers(room);
    const activeGivers = activeGiversList.length;
    round.clues = evaluateClues(round.clues, round.secretWord, Math.max(1, activeGivers));

    const surviving = round.clues.filter((c) => c.status === 'VALID');
    const eliminated = round.clues.filter((c) => c.status !== 'VALID');

    // Replacement Refill: players whose clues crashed/were invalidated write replacement clues
    // while surviving clues remain locked and preserved!
    if (
      room.settings.replaceBashedClues &&
      eliminated.length > 0 &&
      round.refillRound < room.settings.maxBashRefills
    ) {
      const connectedIds = new Set(activeGiversList.map((g) => g.id));
      const nextRefillSlots = eliminated
        .filter((c) => connectedIds.has(c.playerId))
        .map((c) => ({ playerId: c.playerId, slotIndex: c.slotIndex }));

      if (nextRefillSlots.length > 0) {
        round.previousBashedClues = [...round.previousBashedClues, ...eliminated];
        round.clues = surviving;
        round.refillRound += 1;
        round.pendingRefillSlots = nextRefillSlots;
        round.reviewReadyIds = [];

        room.phase = 'CLUE_SUBMISSION';
        const refillSec =
          room.settings.clueTimeSec > 0 ? Math.min(35, room.settings.clueTimeSec) : 0;
        this.scheduleTimer(room, refillSec, () => {
          if (room.phase === 'CLUE_SUBMISSION') {
            this.transitionToReview(room);
          }
        });
        this.callbacks.onToast(room, {
          type: 'warning',
          code: 'BASH_REFILL_STARTED',
          messageAr: `اصطدمت ${eliminated.length} تلميحات! التلميحات الناجية محفوظة وعلى المصطدمين كتابة بدائل الآن 💥`,
          messageEn: `${eliminated.length} clues bashed! Surviving clues stay saved — crashed players submit replacements now 💥`,
        });
        this.emitUpdate(room);
        this.scheduleBotActions(room);
        return;
      }
    }

    round.pendingRefillSlots = [];
    const validCount = surviving.length;

    // Optional re-clue behavior if all clues crashed (when replaceBashedClues is disabled)
    if (
      validCount === 0 &&
      round.clues.length > 0 &&
      room.settings.allBashedBehavior === 'reclue' &&
      !round.reclueUsed
    ) {
      round.reclueUsed = true;
      round.clues = [];
      round.reviewReadyIds = [];
      room.phase = 'CLUE_SUBMISSION';
      this.scheduleTimer(room, Math.min(25, room.settings.clueTimeSec || 25), () => {
        if (room.phase === 'CLUE_SUBMISSION') {
          this.transitionToReview(room);
        }
      });
      this.callbacks.onToast(room, {
        type: 'warning',
        code: 'ALL_BASHED_RECLUE',
        messageAr: 'اصطدمت جميع التلميحات! فرصة سريعة لكتابة تلميحات جديدة 💥',
        messageEn: 'Every clue bashed! Quick second chance to write fresh clues 💥',
      });
      this.emitUpdate(room);
      this.scheduleBotActions(room);
      return;
    }

    room.phase = 'GUESSING';
    this.scheduleTimer(room, room.settings.guessTimeSec, () => {
      if (room.phase === 'GUESSING') {
        this.finishRound(room, 'TIMEOUT');
      }
    });
    this.emitUpdate(room);
    this.scheduleBotActions(room);
  }

  submitGuess(
    roomCode: string,
    playerId: string,
    guessText: string
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'GUESSING') return { ok: false, errorCode: 'WRONG_PHASE' };
    if (playerId !== room.currentRound.guesserId) {
      return { ok: false, errorCode: 'ONLY_GUESSER' };
    }

    const cleaned = guessText.trim();
    if (!cleaned) return { ok: false, errorCode: 'EMPTY_GUESS' };

    const matched = isGuessExactMatch(cleaned, room.currentRound.secretWord);
    this.finishRound(room, matched ? 'CORRECT' : 'WRONG', cleaned);
    return { ok: true };
  }

  passGuess(roomCode: string, playerId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'GUESSING') return { ok: false, errorCode: 'WRONG_PHASE' };
    if (playerId !== room.currentRound.guesserId) {
      return { ok: false, errorCode: 'ONLY_GUESSER' };
    }

    this.finishRound(room, 'PASSED');
    return { ok: true };
  }

  overrideAcceptGuess(
    roomCode: string,
    playerId: string
  ): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'ROUND_RESULT') return { ok: false, errorCode: 'WRONG_PHASE' };

    const round = room.currentRound;
    if (playerId === round.guesserId) return { ok: false, errorCode: 'GUESSER_FORBIDDEN' };
    if (round.outcome !== 'WRONG') return { ok: false, errorCode: 'NOT_OVERRIDABLE' };

    if (!round.overrideAcceptedBy.includes(playerId)) {
      round.overrideAcceptedBy.push(playerId);
    }

    const activeGivers = Math.max(1, this.getActiveClueGivers(room).length);
    const threshold = Math.ceil(activeGivers / 2);

    if (round.overrideAcceptedBy.length >= threshold) {
      // Flip outcome to CORRECT and revert penalties!
      round.outcome = 'CORRECT';
      round.pointsAwarded = 1;
      room.score += 1;
      room.streak += 1;
      room.bestStreak = Math.max(room.bestStreak, room.streak);

      if (room.settings.mode === 'endless') {
        room.livesRemaining = Math.min(room.settings.maxLives, room.livesRemaining + 1);
      } else if (round.penaltyRoundsLost > 0) {
        room.roundsRemaining += round.penaltyRoundsLost;
        round.penaltyRoundsLost = 0;
      }

      const guesser = room.players.find((p) => p.id === round.guesserId);
      if (guesser) {
        guesser.stats.guessesCorrect += 1;
      }

      const lastHist = room.history[room.history.length - 1];
      if (lastHist && lastHist.roundNumber === round.roundNumber) {
        lastHist.outcome = 'CORRECT';
      }

      this.callbacks.onToast(room, {
        type: 'success',
        code: 'OVERRIDE_ACCEPTED',
        messageAr: 'وافق الفريق على قبول التخمين! +1 نقطة 🎉',
        messageEn: 'Team accepted the close guess! +1 point 🎉',
      });
    }

    this.emitUpdate(room);
    return { ok: true };
  }

  private finishRound(room: RoomRecord, outcome: RoundOutcome, guessText?: string): void {
    if (!room.currentRound) return;
    this.clearTimer(room);

    const round = room.currentRound;
    round.outcome = outcome;
    round.guessText = guessText;

    // Update clue-giver stats (include earlier bashed attempts + final round clues)
    const allRoundClues = [...round.previousBashedClues, ...round.clues];
    for (const c of allRoundClues) {
      const giver = room.players.find((p) => p.id === c.playerId);
      if (!giver) continue;
      giver.stats.cluesSubmitted += 1;
      if (c.status === 'VALID') {
        giver.stats.cluesSurvived += 1;
      } else if (c.status === 'AUTO_BASHED' || c.status === 'MANUAL_BASHED') {
        giver.stats.cluesBashed += 1;
      }
    }

    const guesser = room.players.find((p) => p.id === round.guesserId);
    if (guesser && (outcome === 'CORRECT' || outcome === 'WRONG')) {
      guesser.stats.guessesAttempted += 1;
      if (outcome === 'CORRECT') {
        guesser.stats.guessesCorrect += 1;
      }
    }

    const validCluesCount = round.clues.filter((c) => c.status === 'VALID').length;
    const bashedCluesCount = allRoundClues.filter(
      (c) => c.status === 'AUTO_BASHED' || c.status === 'MANUAL_BASHED'
    ).length;

    if (outcome === 'CORRECT') {
      round.pointsAwarded = 1;
      room.score += 1;
      room.streak += 1;
      room.bestStreak = Math.max(room.bestStreak, room.streak);
      if (room.settings.mode !== 'endless') {
        room.roundsRemaining = Math.max(0, room.roundsRemaining - 1);
      }
    } else if (outcome === 'PASSED') {
      round.pointsAwarded = 0;
      const isFreePassAllBashed =
        validCluesCount === 0 && room.settings.allBashedBehavior === 'free_pass';
      if (!isFreePassAllBashed) {
        room.streak = 0;
        if (room.settings.mode !== 'endless') {
          room.roundsRemaining = Math.max(0, room.roundsRemaining - 1);
        }
      }
    } else {
      // WRONG or TIMEOUT
      round.pointsAwarded = 0;
      room.streak = 0;
      if (room.settings.mode === 'endless') {
        room.livesRemaining = Math.max(0, room.livesRemaining - 1);
      } else {
        const extraPenalty = room.settings.wrongGuessPenalty ? 1 : 0;
        const consumed = Math.min(room.roundsRemaining, 1 + extraPenalty);
        round.penaltyRoundsLost = Math.max(0, consumed - 1);
        room.roundsRemaining = Math.max(0, room.roundsRemaining - consumed);
      }
    }

    room.history.push({
      roundNumber: round.roundNumber,
      guesserId: round.guesserId,
      secretWord: round.secretWord.word,
      secretLang: round.secretWord.lang,
      secretCategory: round.secretWord.category,
      secretPackName: round.secretWord.packName,
      guessText,
      outcome,
      validCluesCount,
      bashedCluesCount,
      clues: allRoundClues.map((c) => ({
        playerId: c.playerId,
        rawText: c.rawText,
        status: c.status,
        bashGroupId: c.bashGroupId,
      })),
    });

    room.phase = 'ROUND_RESULT';
    if (this.shouldPauseForReconnect(room)) {
      room.pausedForReconnect = true;
      room.pausedPhaseRemainingSec = ROUND_RESULT_TIMER_SEC;
      this.emitUpdate(room);
      return;
    }
    this.clearPauseState(room);
    this.scheduleTimer(room, ROUND_RESULT_TIMER_SEC, () => {
      if (room.phase === 'ROUND_RESULT') {
        this.advanceFromRoundResult(room);
      }
    });
    this.emitUpdate(room);
  }

  private advanceFromRoundResult(room: RoomRecord): void {
    const isGameOver =
      room.settings.mode === 'endless'
        ? room.livesRemaining <= 0
        : room.roundsRemaining <= 0;

    if (isGameOver) {
      this.clearTimer(room);
      room.phase = 'GAME_OVER';
      this.emitUpdate(room);
      return;
    }

    this.startNextRound(room);
  }

  nextRound(roomCode: string, requesterId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room || !room.currentRound) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    if (room.phase !== 'ROUND_RESULT') return { ok: false, errorCode: 'WRONG_PHASE' };

    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost && requesterId !== room.currentRound.guesserId) {
      return { ok: false, errorCode: 'HOST_OR_GUESSER_ONLY' };
    }

    if (this.pauseForReconnectIfNeeded(room)) {
      this.emitUpdate(room);
      return { ok: false, errorCode: 'WAITING_FOR_RECONNECT' };
    }

    this.advanceFromRoundResult(room);
    return { ok: true };
  }

  endGame(roomCode: string, requesterId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };
    if (room.phase === 'LOBBY' || room.phase === 'GAME_OVER') {
      return { ok: false, errorCode: 'WRONG_PHASE' };
    }

    this.clearTimer(room);
    this.clearPauseState(room);
    room.phase = 'GAME_OVER';
    this.callbacks.onToast(room, {
      type: 'info',
      code: 'HOST_ENDED_GAME',
      messageAr: 'أنهى قائد الغرفة المباراة 🏁',
      messageEn: 'Room host ended the game 🏁',
    });
    this.emitUpdate(room);
    return { ok: true };
  }

  returnToLobby(roomCode: string, requesterId: string): { ok: boolean; errorCode?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, errorCode: 'ROOM_NOT_FOUND' };
    const requester = room.players.find((p) => p.id === requesterId);
    if (!requester?.isHost) return { ok: false, errorCode: 'HOST_ONLY' };

    this.clearTimer(room);
    this.clearPauseState(room);
    room.phase = 'LOBBY';
    room.currentRound = null;
    room.roundsRemaining = room.settings.totalRounds;
    room.livesRemaining = room.settings.maxLives;
    this.emitUpdate(room);
    return { ok: true };
  }

  private scheduleBotActions(room: RoomRecord): void {
    this.clearBotTimers(room);
    if (!room.currentRound) return;
    const round = room.currentRound;
    const roundNum = round.roundNumber;
    const refillAtSchedule = round.refillRound;
    const phaseAtSchedule = room.phase;

    const scale = (ms: number) => Math.max(10, Math.round(ms * this.botDelayScale));

    if (phaseAtSchedule === 'CLUE_SUBMISSION') {
      const botGivers = this.getActiveClueGivers(room).filter((p) => p.isBot);
      const isRefill = round.pendingRefillSlots.length > 0;

      for (const bot of botGivers) {
        const slotsToSubmit = isRefill
          ? round.pendingRefillSlots
              .filter((s) => s.playerId === bot.id)
              .map((s) => s.slotIndex)
          : Array.from({ length: round.cluesPerGiver }, (_, i) => i);

        for (let idx = 0; idx < slotsToSubmit.length; idx++) {
          const slot = slotsToSubmit[idx];
          const delay = scale(1000 + Math.random() * 2000 + idx * 800);
          const handle = setTimeout(() => {
            if (
              room.phase !== 'CLUE_SUBMISSION' ||
              !room.currentRound ||
              room.currentRound.roundNumber !== roundNum ||
              room.currentRound.refillRound !== refillAtSchedule
            ) {
              return;
            }
            const ownKeys = room.currentRound.clues
              .filter((c) => c.playerId === bot.id)
              .map((c) => c.normalizedKey);
            const bannedKeys = room.currentRound.previousBashedClues.map((c) => c.normalizedKey);
            const clueText = pickBotClue(
              room.currentRound.secretWord,
              bot.botPersonality ?? 'balanced',
              ownKeys,
              bannedKeys
            );
            this.submitClue(room.code, bot.id, clueText, slot);
          }, delay);
          handle.unref?.();
          room.botTimers.push(handle);
        }
      }
      return;
    }

    if (phaseAtSchedule === 'BASH_REVIEW') {
      const botGivers = this.getActiveClueGivers(room).filter((p) => p.isBot);
      const anyHumanGiver = this.getActiveClueGivers(room).some((p) => !p.isBot);
      // If all clue-givers are bots (human is the guesser), give a crisp 2.0s beat so human sees BASH review briefly
      const baseMs = anyHumanGiver ? 1400 : 1800;
      for (const bot of botGivers) {
        const delay = scale(baseMs + Math.random() * 1100);
        const handle = setTimeout(() => {
          if (
            room.phase !== 'BASH_REVIEW' ||
            !room.currentRound ||
            room.currentRound.roundNumber !== roundNum ||
            room.currentRound.refillRound !== refillAtSchedule
          ) {
            return;
          }
          if (!room.currentRound.reviewReadyIds.includes(bot.id)) {
            this.markReviewReady(room.code, bot.id);
          }
        }, delay);
        handle.unref?.();
        room.botTimers.push(handle);
      }
      return;
    }

    if (phaseAtSchedule === 'GUESSING') {
      const guesser = room.players.find((p) => p.id === round.guesserId);
      if (!guesser?.isBot) return;

      const delay = scale(2400 + Math.random() * 1600);
      const handle = setTimeout(() => {
        if (
          room.phase !== 'GUESSING' ||
          !room.currentRound ||
          room.currentRound.roundNumber !== roundNum
        ) {
          return;
        }
        const surviving = room.currentRound.clues.filter((c) => c.status === 'VALID');
        const pool = buildWordPool(
          room.settings.wordPackIds,
          room.settings.language,
          room.customPacks
        );
        const decision = decideBotGuess(room.currentRound.secretWord, surviving, pool);
        if (decision.action === 'PASS') {
          this.passGuess(room.code, guesser.id);
        } else {
          this.submitGuess(room.code, guesser.id, decision.text);
        }
      }, delay);
      handle.unref?.();
      room.botTimers.push(handle);
    }
  }

  private cleanupIdleRooms(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const anyHumanConnected = room.players.some((p) => !p.isBot && p.connected);
      if (!anyHumanConnected && now - room.lastActivityAt > 5 * 60 * 1000) {
        this.clearTimer(room);
        this.clearAllDisconnectTimers(room);
        if (room.discordInstanceId) {
          this.discordInstanceIndex.delete(room.discordInstanceId);
        }
        this.rooms.delete(code);
        void this.redisStore?.deleteRoom(code, room.discordInstanceId);
      } else if (now - room.lastActivityAt > ROOM_TTL_MS) {
        this.clearTimer(room);
        this.clearAllDisconnectTimers(room);
        if (room.discordInstanceId) {
          this.discordInstanceIndex.delete(room.discordInstanceId);
        }
        this.rooms.delete(code);
        void this.redisStore?.deleteRoom(code, room.discordInstanceId);
      }
    }
  }
}
