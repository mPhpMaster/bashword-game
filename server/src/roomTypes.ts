import {
  Phase,
  Player,
  RoomSettings,
  RoundHistoryItem,
  RoundState,
} from '@bashword/shared';
import { WordPackDefinition } from './wordPacks.js';

export interface ServerPlayer extends Player {
  socketId: string | null;
  reconnectToken: string;
  disconnectTimerHandle?: ReturnType<typeof setTimeout> | null;
  disconnectDebounceHandle?: ReturnType<typeof setTimeout> | null;
}

export interface RoomRecord {
  code: string;
  version: number;
  discordInstanceId?: string;
  discordChannelId?: string;
  phase: Phase;
  settings: RoomSettings;
  players: ServerPlayer[];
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
  usedWordIds: Set<string>;
  customPacks: WordPackDefinition[];
  timerHandle: ReturnType<typeof setTimeout> | null;
  botTimers: ReturnType<typeof setTimeout>[];
  createdAt: number;
  lastActivityAt: number;
}
