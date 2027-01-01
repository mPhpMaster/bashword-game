import crypto from 'node:crypto';
import { Redis } from 'ioredis';
import {
  Phase,
  RoomSettings,
  RoundHistoryItem,
  RoundState,
} from '@bashword/shared';
import { RoomRecord, ServerPlayer } from './roomTypes.js';
import { WordPackDefinition } from './wordPacks.js';

const ROOM_KEY_PREFIX = 'bw:room:';
const DISCORD_KEY_PREFIX = 'bw:dc:';
const SYNC_CHANNEL = 'bw:room_sync';
const ROOM_TTL_SEC = 2 * 60 * 60; // 2 hours

export interface SerializedPlayer
  extends Omit<ServerPlayer, 'disconnectTimerHandle' | 'disconnectDebounceHandle'> {}

export interface SerializedRoomRecord {
  code: string;
  version: number;
  discordInstanceId?: string;
  discordChannelId?: string;
  phase: Phase;
  settings: RoomSettings;
  players: SerializedPlayer[];
  score: number;
  streak: number;
  bestStreak: number;
  livesRemaining: number;
  roundsRemaining: number;
  roundNumber: number;
  guesserCursor: number;
  phaseEndsAt: number | null;
  pausedForReconnect: boolean;
  pausedPhaseRemainingSec: number | null;
  currentRound: RoundState | null;
  history: RoundHistoryItem[];
  usedWordIds: string[];
  customPacks: WordPackDefinition[];
  createdAt: number;
  lastActivityAt: number;
}

export type RoomSyncMessage =
  | { type: 'updated'; senderId: string; snapshot: SerializedRoomRecord }
  | { type: 'deleted'; senderId: string; code: string; discordInstanceId?: string };

export function serializeRoom(room: RoomRecord): SerializedRoomRecord {
  return {
    code: room.code,
    version: room.version,
    discordInstanceId: room.discordInstanceId,
    discordChannelId: room.discordChannelId,
    phase: room.phase,
    settings: room.settings,
    players: room.players.map((p) => {
      const {
        disconnectTimerHandle: _ignored1,
        disconnectDebounceHandle: _ignored2,
        ...rest
      } = p;
      return rest;
    }),
    score: room.score,
    streak: room.streak,
    bestStreak: room.bestStreak,
    livesRemaining: room.livesRemaining,
    roundsRemaining: room.roundsRemaining,
    roundNumber: room.roundNumber,
    guesserCursor: room.guesserCursor,
    phaseEndsAt: room.phaseEndsAt,
    pausedForReconnect: room.pausedForReconnect,
    pausedPhaseRemainingSec: room.pausedPhaseRemainingSec,
    currentRound: room.currentRound,
    history: room.history,
    usedWordIds: Array.from(room.usedWordIds),
    customPacks: room.customPacks,
    createdAt: room.createdAt,
    lastActivityAt: room.lastActivityAt,
  };
}

export function deserializeRoom(data: SerializedRoomRecord): RoomRecord {
  return {
    ...data,
    version: data.version ?? 1,
    players: data.players.map((p) => ({
      ...p,
      disconnectTimerHandle: null,
      disconnectDebounceHandle: null,
    })),
    usedWordIds: new Set(Array.isArray(data.usedWordIds) ? data.usedWordIds : []),
    timerHandle: null,
    botTimers: [],
  };
}

function createRedisClient(url: string): Redis {
  const client = new Redis(url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: false,
    retryStrategy: (times) => Math.min(times * 200, 2000),
  });
  client.on('error', (err) => {
    console.error('[Bashword Redis] connection error:', err.message);
  });
  return client;
}

export class RedisRoomStore {
  readonly instanceId = crypto.randomUUID();
  readonly cmd: Redis;
  readonly syncSub: Redis;
  readonly adapterPub: Redis;
  readonly adapterSub: Redis;
  private syncHandler: ((msg: RoomSyncMessage) => void) | null = null;

  constructor(redisUrl: string) {
    this.cmd = createRedisClient(redisUrl);
    this.syncSub = createRedisClient(redisUrl);
    this.adapterPub = createRedisClient(redisUrl);
    this.adapterSub = createRedisClient(redisUrl);

    this.syncSub.subscribe(SYNC_CHANNEL).catch((err) => {
      console.error('[Bashword Redis] subscribe failed:', err instanceof Error ? err.message : err);
    });

    this.syncSub.on('message', (channel, raw) => {
      if (channel !== SYNC_CHANNEL || !this.syncHandler) return;
      try {
        const msg = JSON.parse(raw) as RoomSyncMessage;
        if (!msg || msg.senderId === this.instanceId) return;
        this.syncHandler(msg);
      } catch {
        // ignore malformed pub/sub message
      }
    });
  }

  onSync(handler: (msg: RoomSyncMessage) => void): void {
    this.syncHandler = handler;
  }

  async getRoom(code: string): Promise<SerializedRoomRecord | null> {
    try {
      const raw = await this.cmd.get(`${ROOM_KEY_PREFIX}${code.toUpperCase()}`);
      if (!raw) return null;
      return JSON.parse(raw) as SerializedRoomRecord;
    } catch {
      return null;
    }
  }

  async getRoomCodeByDiscordInstance(instanceId: string): Promise<string | null> {
    try {
      const code = await this.cmd.get(`${DISCORD_KEY_PREFIX}${instanceId}`);
      return code ? code.toUpperCase() : null;
    } catch {
      return null;
    }
  }

  async saveRoom(room: RoomRecord): Promise<void> {
    try {
      const snapshot = serializeRoom(room);
      const json = JSON.stringify(snapshot);
      const pipeline = this.cmd.pipeline();
      pipeline.setex(`${ROOM_KEY_PREFIX}${room.code}`, ROOM_TTL_SEC, json);
      if (room.discordInstanceId) {
        pipeline.setex(`${DISCORD_KEY_PREFIX}${room.discordInstanceId}`, ROOM_TTL_SEC, room.code);
      }
      const syncMsg: RoomSyncMessage = {
        type: 'updated',
        senderId: this.instanceId,
        snapshot,
      };
      pipeline.publish(SYNC_CHANNEL, JSON.stringify(syncMsg));
      await pipeline.exec();
    } catch (err) {
      console.error('[Bashword Redis] saveRoom failed:', err instanceof Error ? err.message : err);
    }
  }

  async deleteRoom(code: string, discordInstanceId?: string): Promise<void> {
    try {
      const pipeline = this.cmd.pipeline();
      pipeline.del(`${ROOM_KEY_PREFIX}${code.toUpperCase()}`);
      if (discordInstanceId) {
        pipeline.del(`${DISCORD_KEY_PREFIX}${discordInstanceId}`);
      }
      const syncMsg: RoomSyncMessage = {
        type: 'deleted',
        senderId: this.instanceId,
        code: code.toUpperCase(),
        discordInstanceId,
      };
      pipeline.publish(SYNC_CHANNEL, JSON.stringify(syncMsg));
      await pipeline.exec();
    } catch {
      // ignore cleanup errors
    }
  }

  async close(): Promise<void> {
    await Promise.allSettled([
      this.cmd.quit(),
      this.syncSub.quit(),
      this.adapterPub.quit(),
      this.adapterSub.quit(),
    ]);
  }
}
