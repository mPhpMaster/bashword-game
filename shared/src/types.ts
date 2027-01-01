export type Locale = 'ar' | 'en';

export type PackLanguage = 'ar' | 'en' | 'mixed';

export type GameMode = 'classic' | 'endless' | 'blitz';

export type Phase =
  | 'LOBBY'
  | 'CLUE_SUBMISSION'
  | 'BASH_REVIEW'
  | 'GUESSING'
  | 'ROUND_RESULT'
  | 'GAME_OVER';

export type ClueStatus =
  | 'VALID'
  | 'AUTO_BASHED'
  | 'MANUAL_BASHED'
  | 'INVALID_RULE';

export type ClueWarning = 'SIMILAR' | 'CROSS_SCRIPT' | 'LONG_WORD';

export type AllBashedBehavior = 'free_pass' | 'blind_guess' | 'reclue';

export type FlagReason = 'BASH' | 'MERGED_WORDS' | 'MISSPELLED' | 'TRANSLATION' | 'RHYME' | 'OTHER';

export type WordDifficulty = 'easy' | 'medium' | 'hard';

export type DifficultyFilter = 'all' | WordDifficulty;

export interface WordEntry {
  id: string;
  word: string;
  lang: 'ar' | 'en';
  category: string;
  /** Set for custom packs so lookup prioritizes "word + packName" */
  packName?: string;
  difficulty: WordDifficulty;
  /** Translations or closely-linked forbidden variants (e.g. Arabic<->English counterpart) */
  forbidden?: string[];
}

export interface WordPackSummary {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  lang: 'ar' | 'en';
  count: number;
  isCustom?: boolean;
  ownerId?: string;
  ownerName?: string;
  personalPackId?: string;
}

export interface RoomSettings {
  language: PackLanguage;
  difficulty: DifficultyFilter;
  mode: GameMode;
  totalRounds: number;
  maxLives: number; // used in endless mode
  clueTimeSec: number; // 0 = no timer
  reviewTimeSec: number; // 0 = no timer
  guessTimeSec: number; // 0 = no timer
  wordPackIds: string[];
  cluesPerPlayer: number; // 0 = auto (2 for 2-3 players, 1 for 4+), or explicit 1..5
  allowTwoCluesForThreePlayers: boolean;
  replaceBashedClues: boolean;
  maxBashRefills: number;
  wrongGuessPenalty: boolean;
  allBashedBehavior: AllBashedBehavior;
}

export interface PlayerStats {
  cluesSubmitted: number;
  cluesSurvived: number;
  cluesBashed: number;
  guessesAttempted: number;
  guessesCorrect: number;
}

export type BotPersonality = 'obvious' | 'balanced' | 'creative';

export interface Player {
  id: string;
  name: string;
  avatarColor: string;
  avatarEmoji: string;
  avatarUrl?: string;
  discordUserId?: string;
  isHost: boolean;
  isBot?: boolean;
  botPersonality?: BotPersonality;
  connected: boolean;
  disconnectedAt?: number | null;
  reconnectDeadline?: number | null;
  stats: PlayerStats;
}

export interface ClueEntry {
  id: string;
  playerId: string;
  slotIndex: number; // 0 normally, 0 or 1 in 3-player duo clues mode
  rawText: string;
  normalizedKey: string;
  status: ClueStatus;
  bashGroupId?: string;
  warnings: ClueWarning[];
  flagVotes: Record<string, FlagReason>; // voterPlayerId -> reason
}

export type RoundOutcome = 'CORRECT' | 'WRONG' | 'PASSED' | 'TIMEOUT';

export interface RefillSlot {
  playerId: string;
  slotIndex: number;
}

export interface RoundState {
  roundNumber: number;
  guesserId: string;
  secretWord: WordEntry;
  cluesPerGiver: number;
  clues: ClueEntry[];
  previousBashedClues: ClueEntry[];
  refillRound: number;
  pendingRefillSlots: RefillSlot[];
  reviewReadyIds: string[];
  skipWordVotes: string[];
  guessText?: string;
  outcome?: RoundOutcome;
  overrideAcceptedBy: string[];
  pointsAwarded: number;
  penaltyRoundsLost: number;
  reclueUsed: boolean;
}

export interface RoundHistoryItem {
  roundNumber: number;
  guesserId: string;
  secretWord: string;
  secretLang: 'ar' | 'en';
  secretCategory?: string;
  secretPackName?: string;
  guessText?: string;
  outcome: RoundOutcome;
  validCluesCount: number;
  bashedCluesCount: number;
  clues: Array<{
    playerId: string;
    rawText: string;
    status: ClueStatus;
    bashGroupId?: string;
  }>;
}

/**
 * Projected clue visible to a specific player depending on their role and current phase.
 * Anti-cheat: Guesser never receives rawText of hidden/bashed clues until ROUND_RESULT.
 */
export interface ProjectedClue {
  id: string;
  playerId: string;
  slotIndex: number;
  rawText: string | null;
  status: ClueStatus | 'HIDDEN';
  bashGroupId?: string;
  warnings: ClueWarning[];
  flagVotes: Record<string, FlagReason>;
}

export interface ProjectedRoundState {
  roundNumber: number;
  guesserId: string;
  secretWord: WordEntry | null; // ALWAYS null for guesser before ROUND_RESULT
  cluesPerGiver: number;
  /** Number of clues submitted per playerId */
  submissionProgress: Record<string, number>;
  clues: ProjectedClue[];
  previousBashedClues: ProjectedClue[];
  refillRound: number;
  pendingRefillSlots: RefillSlot[];
  bashedCount: number;
  invalidCount: number;
  validCount: number;
  reviewReadyIds: string[];
  skipWordVotes: string[];
  guessText?: string;
  outcome?: RoundOutcome;
  overrideAcceptedBy: string[];
  pointsAwarded: number;
  penaltyRoundsLost: number;
  reclueUsed: boolean;
}

export interface PlayerAward {
  code: 'BASH_MAGNET' | 'LONE_WOLF' | 'CLUTCH_GUESSER' | 'TEAM_MVP';
  playerId: string;
  value: number;
}

export interface ProjectedRoomState {
  code: string;
  discordInstanceId?: string;
  phase: Phase;
  youId: string;
  settings: RoomSettings;
  players: Player[];
  score: number;
  streak: number;
  bestStreak: number;
  livesRemaining: number;
  roundsRemaining: number;
  roundNumber: number;
  phaseEndsAt: number | null;
  pausedForReconnect?: boolean;
  serverNow: number;
  currentRound: ProjectedRoundState | null;
  history: RoundHistoryItem[];
  availablePacks: WordPackSummary[];
  awards: PlayerAward[];
}

export interface ClueValidationResult {
  ok: boolean;
  errorCode?:
    | 'EMPTY'
    | 'MULTIPLE_WORDS'
    | 'INVALID_CHARS'
    | 'TOO_LONG'
    | 'CONTAINS_SECRET'
    | 'TRANSLATION_OF_SECRET'
    | 'DUPLICATE_OWN_SLOT'
    | 'ALREADY_BASHED_WORD';
  cleanedText: string;
  normalizedKey: string;
}

export interface ReactionEvent {
  id: string;
  playerId: string;
  playerName: string;
  emoji: string;
  timestamp: number;
}

export interface WordLookupDefinition {
  partOfSpeech?: string;
  definition: string;
  example?: string;
}

export interface WordLookupResult {
  query: string;
  context?: string;
  detectedLang: 'ar' | 'en';
  title: string;
  phonetic?: string;
  description?: string;
  summary?: string;
  translation?: {
    lang: 'ar' | 'en';
    title: string;
    description?: string;
    summary?: string;
  };
  definitions: WordLookupDefinition[];
  imageUrl?: string;
  wikiUrl?: string;
  googleUrl: string;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  language: 'en',
  difficulty: 'all',
  mode: 'classic',
  totalRounds: 10,
  maxLives: 3,
  clueTimeSec: 45,
  reviewTimeSec: 25,
  guessTimeSec: 60,
  wordPackIds: ['en-classic', 'en-pop'],
  cluesPerPlayer: 0,
  allowTwoCluesForThreePlayers: true,
  replaceBashedClues: true,
  maxBashRefills: 2,
  wrongGuessPenalty: false,
  allBashedBehavior: 'free_pass',
};

export const AVATAR_COLORS = [
  '#2563EB',
  '#DC2626',
  '#059669',
  '#D97706',
  '#0891B2',
  '#E11D48',
  '#4F46E5',
  '#65A30D',
  '#EA580C',
  '#0D9488',
];

export const AVATAR_EMOJIS = [
  '🦊', '🐼', '🦁', '🐙', '🦉', '🐸', '🐯', '🦄', '🐝', '🐧', '🦖', '🐨',
];

export const REACTION_EMOJIS = [
  '😂', '😭', '💥', '😱', '💀', '🔥',
  '👏', '🤡', '🤔', '😤', '🥳', '❤️',
] as const;
