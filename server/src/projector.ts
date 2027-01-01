import {
  Player,
  PlayerAward,
  ProjectedClue,
  ProjectedRoomState,
  ProjectedRoundState,
} from '@bashword/shared';
import { RoomRecord } from './roomTypes.js';
import { getPackSummaries } from './wordPacks.js';

function stripServerPlayer(p: RoomRecord['players'][number]): Player {
  return {
    id: p.id,
    name: p.name,
    avatarColor: p.avatarColor,
    avatarEmoji: p.avatarEmoji,
    avatarUrl: p.avatarUrl,
    discordUserId: p.discordUserId,
    isHost: p.isHost,
    isBot: p.isBot,
    botPersonality: p.botPersonality,
    connected: p.connected,
    disconnectedAt: p.disconnectedAt ?? null,
    reconnectDeadline: p.reconnectDeadline ?? null,
    stats: { ...p.stats },
  };
}

export function computeAwards(room: RoomRecord): PlayerAward[] {
  if (room.phase !== 'GAME_OVER' || room.players.length === 0) return [];
  const awards: PlayerAward[] = [];

  // Bash Magnet: highest cluesBashed (> 0)
  const bashSorted = [...room.players]
    .filter((p) => p.stats.cluesBashed > 0)
    .sort((a, b) => b.stats.cluesBashed - a.stats.cluesBashed);
  if (bashSorted[0]) {
    awards.push({
      code: 'BASH_MAGNET',
      playerId: bashSorted[0].id,
      value: bashSorted[0].stats.cluesBashed,
    });
  }

  // Lone Wolf: highest cluesSurvived (> 0)
  const wolfSorted = [...room.players]
    .filter((p) => p.stats.cluesSurvived > 0)
    .sort((a, b) => b.stats.cluesSurvived - a.stats.cluesSurvived);
  if (wolfSorted[0]) {
    awards.push({
      code: 'LONE_WOLF',
      playerId: wolfSorted[0].id,
      value: wolfSorted[0].stats.cluesSurvived,
    });
  }

  // Clutch Guesser: highest guessesCorrect (> 0)
  const guessSorted = [...room.players]
    .filter((p) => p.stats.guessesCorrect > 0)
    .sort((a, b) => b.stats.guessesCorrect - a.stats.guessesCorrect);
  if (guessSorted[0]) {
    awards.push({
      code: 'CLUTCH_GUESSER',
      playerId: guessSorted[0].id,
      value: guessSorted[0].stats.guessesCorrect,
    });
  }

  return awards;
}

/**
 * Projects the internal room state for a specific viewer.
 * ANTI-CHEAT GUARANTEE:
 * - While phase is CLUE_SUBMISSION, BASH_REVIEW, or GUESSING:
 *   The guesser NEVER receives `secretWord`.
 * - While phase is CLUE_SUBMISSION or BASH_REVIEW:
 *   The guesser NEVER receives any clue text (`rawText` is null and `clues` is empty).
 * - While phase is GUESSING:
 *   The guesser ONLY receives VALID clues (no bashed or invalid clue texts).
 * - During CLUE_SUBMISSION:
 *   Clue-givers only see their own submitted clues, never other players' clues (prevents copying/coordinating).
 */
export function projectRoomState(
  room: RoomRecord,
  viewerPlayerId: string
): ProjectedRoomState {
  const players = room.players.map(stripServerPlayer);
  let projectedRound: ProjectedRoundState | null = null;

  if (room.currentRound) {
    const r = room.currentRound;
    const isGuesser = viewerPlayerId === r.guesserId;
    const isRevealed = room.phase === 'ROUND_RESULT' || room.phase === 'GAME_OVER';

    // Count submitted clues per player
    const submissionProgress: Record<string, number> = {};
    for (const p of room.players) {
      if (p.id !== r.guesserId) {
        submissionProgress[p.id] = 0;
      }
    }
    for (const c of r.clues) {
      submissionProgress[c.playerId] = (submissionProgress[c.playerId] ?? 0) + 1;
    }

    const validCount = r.clues.filter((c) => c.status === 'VALID').length;
    const currentBashed = r.clues.filter(
      (c) => c.status === 'AUTO_BASHED' || c.status === 'MANUAL_BASHED'
    ).length;
    const prevBashed = r.previousBashedClues.filter(
      (c) => c.status === 'AUTO_BASHED' || c.status === 'MANUAL_BASHED'
    ).length;
    const bashedCount = currentBashed + prevBashed;
    const invalidCount =
      r.clues.filter((c) => c.status === 'INVALID_RULE').length +
      r.previousBashedClues.filter((c) => c.status === 'INVALID_RULE').length;

    const projectedPreviousBashed: ProjectedClue[] =
      isGuesser && !isRevealed
        ? []
        : r.previousBashedClues.map((c) => ({
            id: c.id,
            playerId: c.playerId,
            slotIndex: c.slotIndex,
            rawText: c.rawText,
            status: c.status,
            bashGroupId: c.bashGroupId,
            warnings: [],
            flagVotes: { ...c.flagVotes },
          }));

    let projectedClues: ProjectedClue[] = [];

    if (isRevealed) {
      // Full reveal for everyone!
      projectedClues = r.clues.map((c) => ({
        id: c.id,
        playerId: c.playerId,
        slotIndex: c.slotIndex,
        rawText: c.rawText,
        status: c.status,
        bashGroupId: c.bashGroupId,
        warnings: c.warnings,
        flagVotes: { ...c.flagVotes },
      }));
    } else if (room.phase === 'CLUE_SUBMISSION') {
      if (isGuesser) {
        projectedClues = [];
      } else {
        // Clue-givers only see their own submitted clues during submission
        projectedClues = r.clues
          .filter((c) => c.playerId === viewerPlayerId)
          .map((c) => ({
            id: c.id,
            playerId: c.playerId,
            slotIndex: c.slotIndex,
            rawText: c.rawText,
            status: 'VALID',
            warnings: [],
            flagVotes: {},
          }));
      }
    } else if (room.phase === 'BASH_REVIEW') {
      if (isGuesser) {
        // Guesser sees nothing yet!
        projectedClues = [];
      } else {
        // Clue-givers review all clues together
        projectedClues = r.clues.map((c) => ({
          id: c.id,
          playerId: c.playerId,
          slotIndex: c.slotIndex,
          rawText: c.rawText,
          status: c.status,
          bashGroupId: c.bashGroupId,
          warnings: [...c.warnings],
          flagVotes: { ...c.flagVotes },
        }));
      }
    } else if (room.phase === 'GUESSING') {
      if (isGuesser) {
        // Guesser ONLY sees surviving VALID clues — never bashed/invalid clue texts
        projectedClues = r.clues
          .filter((c) => c.status === 'VALID')
          .map((c) => ({
            id: c.id,
            playerId: c.playerId,
            slotIndex: c.slotIndex,
            rawText: c.rawText,
            status: 'VALID',
            warnings: [],
            flagVotes: {},
          }));
      } else {
        // Clue-givers can see all clues and their statuses while watching the guesser
        projectedClues = r.clues.map((c) => ({
          id: c.id,
          playerId: c.playerId,
          slotIndex: c.slotIndex,
          rawText: c.rawText,
          status: c.status,
          bashGroupId: c.bashGroupId,
          warnings: [...c.warnings],
          flagVotes: { ...c.flagVotes },
        }));
      }
    }

    projectedRound = {
      roundNumber: r.roundNumber,
      guesserId: r.guesserId,
      secretWord: isGuesser && !isRevealed ? null : r.secretWord,
      cluesPerGiver: r.cluesPerGiver,
      submissionProgress,
      clues: projectedClues,
      previousBashedClues: projectedPreviousBashed,
      refillRound: r.refillRound,
      pendingRefillSlots: r.pendingRefillSlots.map((s) => ({ ...s })),
      bashedCount,
      invalidCount,
      validCount,
      reviewReadyIds: [...r.reviewReadyIds],
      skipWordVotes: isGuesser ? [] : [...(r.skipWordVotes ?? [])],
      guessText: r.guessText,
      outcome: r.outcome,
      overrideAcceptedBy: [...r.overrideAcceptedBy],
      pointsAwarded: r.pointsAwarded,
      penaltyRoundsLost: r.penaltyRoundsLost,
      reclueUsed: r.reclueUsed,
    };
  }

  return {
    code: room.code,
    discordInstanceId: room.discordInstanceId,
    phase: room.phase,
    youId: viewerPlayerId,
    settings: { ...room.settings, wordPackIds: [...room.settings.wordPackIds] },
    players,
    score: room.score,
    streak: room.streak,
    bestStreak: room.bestStreak,
    livesRemaining: room.livesRemaining,
    roundsRemaining: room.roundsRemaining,
    roundNumber: room.roundNumber,
    phaseEndsAt: room.phaseEndsAt,
    pausedForReconnect: room.pausedForReconnect,
    serverNow: Date.now(),
    currentRound: projectedRound,
    history: room.history,
    availablePacks: getPackSummaries(room.customPacks),
    awards: computeAwards(room),
  };
}
