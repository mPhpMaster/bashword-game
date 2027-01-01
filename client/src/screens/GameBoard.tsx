import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  Flame,
  Heart,
  HelpCircle,
  LogOut,
  OctagonX,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Trophy,
  UserX,
  Users,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import {
  FlagReason,
  isGuessCloseMatch,
  Locale,
  ProjectedRoomState,
  ReactionEvent,
} from '@bashword/shared';
import { getT } from '../i18n';
import { PhaseTimer } from '../components/PhaseTimer';
import { ClueCard } from '../components/ClueCard';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ReactionBar } from '../components/ReactionBar';
import { SearchWordButton } from '../components/SearchWordButton';
import { ReconnectCountdown } from '../components/ReconnectCountdown';

interface GameBoardProps {
  room: ProjectedRoomState;
  locale: Locale;
  inDiscord?: boolean;
  reactions: ReactionEvent[];
  onSubmitClue: (text: string, slotIndex: number) => Promise<{ ok: boolean; errorCode?: string }>;
  onToggleFlag: (clueId: string, reason: FlagReason) => Promise<{ ok: boolean }>;
  onMarkReviewReady: () => Promise<{ ok: boolean }>;
  onSubmitGuess: (text: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onPassGuess: () => Promise<{ ok: boolean }>;
  onOverrideAccept: () => Promise<{ ok: boolean }>;
  onNextRound: () => Promise<{ ok: boolean }>;
  onVoteSkipWord: () => Promise<{ ok: boolean }>;
  onEndGame: () => Promise<{ ok: boolean }>;
  onKickPlayer: (playerId: string) => Promise<{ ok: boolean }>;
  onTransferHost: (playerId: string) => Promise<{ ok: boolean }>;
  onReturnToLobby: () => Promise<{ ok: boolean }>;
  onLeaveRoom: () => void;
  onSendReaction: (emoji: string) => void;
}

export function GameBoard({
  room,
  locale,
  inDiscord = false,
  reactions,
  onSubmitClue,
  onToggleFlag,
  onMarkReviewReady,
  onSubmitGuess,
  onPassGuess,
  onOverrideAccept,
  onNextRound,
  onVoteSkipWord,
  onEndGame,
  onKickPlayer,
  onTransferHost,
  onReturnToLobby,
  onLeaveRoom,
  onSendReaction,
}: GameBoardProps) {
  const t = getT(locale);
  const round = room.currentRound;
  const me = room.players.find((p) => p.id === room.youId);
  const isHost = Boolean(me?.isHost);
  const isGuesser = Boolean(round && round.guesserId === room.youId);
  const guesser = round ? room.players.find((p) => p.id === round.guesserId) : undefined;
  const playerMap = new Map(room.players.map((p) => [p.id, p]));

  const slotsCount = Math.max(1, round?.cluesPerGiver ?? 1);
  const [clueInputs, setClueInputs] = useState<string[]>(() => Array(slotsCount).fill(''));
  const [clueErrors, setClueErrors] = useState<(string | null)[]>(() => Array(slotsCount).fill(null));
  const clueInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [guessInput, setGuessInput] = useState('');
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [playersModalOpen, setPlayersModalOpen] = useState(false);

  // Reset inputs when a new round, secret word change, refill attempt, or clue slot count changes
  useEffect(() => {
    setClueInputs(Array(slotsCount).fill(''));
    setClueErrors(Array(slotsCount).fill(null));
    setGuessInput('');
  }, [round?.roundNumber, round?.secretWord?.id, round?.refillRound, round?.reclueUsed, slotsCount]);

  const translateErr = (code?: string) => {
    if (!code) return null;
    return (t.errors as Record<string, string>)[code] || code;
  };

  const handleClueSubmit = async (slotIdx: number, e: React.FormEvent) => {
    e.preventDefault();
    const res = await onSubmitClue(clueInputs[slotIdx] || '', slotIdx);
    setClueErrors((prev) => {
      const next = [...prev];
      next[slotIdx] = res.ok ? null : translateErr(res.errorCode);
      return next;
    });

    // If accepted, automatically jump focus to the next editable clue input!
    if (res.ok && round) {
      const isRefill = round.pendingRefillSlots.length > 0;
      const pendingSet = new Set(
        round.pendingRefillSlots
          .filter((s) => s.playerId === room.youId)
          .map((s) => s.slotIndex)
      );
      for (let i = slotIdx + 1; i < round.cluesPerGiver; i++) {
        if (isRefill && !pendingSet.has(i)) continue;
        const target = clueInputRefs.current[i];
        if (target) {
          requestAnimationFrame(() => target.focus());
          break;
        }
      }
    }
  };

  const handleGuessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guessInput.trim()) return;
    await onSubmitGuess(guessInput.trim());
  };

  const totalTimerSec =
    room.phase === 'CLUE_SUBMISSION'
      ? room.settings.clueTimeSec
      : room.phase === 'BASH_REVIEW'
      ? room.settings.reviewTimeSec
      : room.phase === 'GUESSING'
      ? room.settings.guessTimeSec
      : room.phase === 'ROUND_RESULT'
      ? 12
      : 0;

  // ===================== GAME OVER VIEW =====================
  if (room.phase === 'GAME_OVER') {
    const awardLabels: Record<string, string> = {
      BASH_MAGNET: t.awardBashMagnet,
      LONE_WOLF: t.awardLoneWolf,
      CLUTCH_GUESSER: t.awardClutchGuesser,
    };

    return (
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="bw-purple-card px-6 pb-8 pt-12 mt-6 text-center"
        >
          <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">
            <Trophy className="w-7 h-7 text-ink" />
          </div>
          <h1 className="text-3xl font-black text-white mb-5">{t.gameOverTitle}</h1>

          <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto mb-6">
            <div className="p-4 rounded-2xl bg-quizyellow text-ink border-2 border-ink shadow-card-sm">
              <div className="text-xs font-extrabold opacity-80">{t.finalScore}</div>
              <div className="text-4xl font-black font-display">
                {room.score}
                {room.settings.mode !== 'endless' && (
                  <span className="text-lg opacity-60">/{room.settings.totalRounds}</span>
                )}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white text-ink border-2 border-ink shadow-card-sm">
              <div className="text-xs font-extrabold text-muted">{t.bestStreak}</div>
              <div className="text-4xl font-black text-quizpurple font-display">
                {room.bestStreak} 🔥
              </div>
            </div>
          </div>

          {room.awards.length > 0 && (
            <div className="mb-6">
              <h2 className="text-sm font-black uppercase text-quizyellow mb-3">
                {t.awardsTitle}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {room.awards.map((award) => {
                  const p = playerMap.get(award.playerId);
                  if (!p) return null;
                  return (
                    <div
                      key={award.code}
                      className="p-3 rounded-2xl bg-white text-ink border-2 border-ink shadow-card-sm flex items-center gap-3 text-start"
                    >
                      <PlayerAvatar player={p} size="md" />
                      <div className="min-w-0">
                        <div className="text-xs font-black text-quizpurple">
                          {awardLabels[award.code] || award.code}
                        </div>
                        <div className="font-extrabold truncate">{p.name}</div>
                        <div className="text-xs font-bold text-muted">×{award.value}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {isHost ? (
              <button type="button" onClick={onReturnToLobby} className="bw-btn-amber px-8 py-3">
                <RotateCcw className="w-5 h-5" />
                {t.playAgain}
              </button>
            ) : (
              <p className="text-sm font-extrabold text-white bg-ink/25 border border-white/25 rounded-full px-4 py-1.5">
                {t.waitingForHost}
              </p>
            )}
            {!inDiscord && (
              <button type="button" onClick={onLeaveRoom} className="bw-btn-ghost px-5 py-3">
                <LogOut className="w-4 h-4" />
                {t.leaveRoom}
              </button>
            )}
          </div>
        </motion.div>

        {/* History Log */}
        <div className="bw-card p-5">
          <h2 className="text-lg font-black mb-3">{t.roundLog}</h2>
          <div className="space-y-2">
            {room.history.map((h) => {
              const g = playerMap.get(h.guesserId);
              return (
                <div
                  key={h.roundNumber}
                  className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-display font-black text-muted">#{h.roundNumber}</span>
                    <span className="font-black text-base">{h.secretWord}</span>
                    <SearchWordButton
                      word={h.secretWord}
                      context={h.secretPackName || h.secretCategory}
                      preferContext={Boolean(h.secretPackName)}
                      locale={locale}
                      size="xs"
                    />
                    <span className="text-xs font-bold text-muted">
                      ({g?.avatarEmoji} {g?.name})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <span className="px-2.5 py-0.5 rounded-full bg-white border border-ink text-bash">
                      💥 {h.bashedCluesCount}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full border-2 border-ink ${
                        h.outcome === 'CORRECT'
                          ? 'bg-mint text-ink'
                          : h.outcome === 'PASSED'
                          ? 'bg-quizyellow text-ink'
                          : 'bg-bash text-white'
                      }`}
                    >
                      {h.outcome}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <ReactionBar reactions={reactions} onSend={onSendReaction} />
      </div>
    );
  }

  if (!round) return null;

  const activeGivers = room.players.filter((p) => p.connected && p.id !== round.guesserId);
  const activeHumanGivers = activeGivers.filter((p) => !p.isBot);
  const skipWordThreshold = Math.floor(Math.max(1, activeHumanGivers.length) / 2) + 1;
  const skipWordVotes = round.skipWordVotes ?? [];
  const hasVotedSkipWord = skipWordVotes.includes(room.youId);
  const disconnectedPlayers = room.players.filter((p) => !p.connected);
  const mySubmittedSlots = new Map(
    round.clues.filter((c) => c.playerId === room.youId).map((c) => [c.slotIndex, c.rawText])
  );
  const isRefillMode = round.pendingRefillSlots.length > 0;
  const myPendingSlots = round.pendingRefillSlots
    .filter((s) => s.playerId === room.youId)
    .map((s) => s.slotIndex);
  const needsMyRefill = isRefillMode && myPendingSlots.length > 0;
  const burntUniqueWords = Array.from(
    new Set(round.previousBashedClues.map((c) => c.rawText).filter(Boolean) as string[])
  );
  const hasCurrentRoundCrashes = round.clues.some((c) => c.status !== 'VALID');
  const willTriggerRefill =
    room.settings.replaceBashedClues &&
    hasCurrentRoundCrashes &&
    round.refillRound < room.settings.maxBashRefills;
  const isMeReadyInReview = round.reviewReadyIds.includes(room.youId);

  const closeGuessCandidate =
    room.phase === 'ROUND_RESULT' &&
    round.outcome === 'WRONG' &&
    Boolean(round.guessText && round.secretWord && isGuessCloseMatch(round.guessText, round.secretWord));

  return (
    <div className="max-w-4xl mx-auto px-3 sm:px-4 pt-3 pb-20 md:pb-6 space-y-3.5">
      {/* Top HUD Bar */}
      <div className="bw-card p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="bw-pill bg-quizpurple text-white font-display">
              {t.round} #{round.roundNumber}
            </span>
            <span className="bw-pill bg-mint text-ink">
              <Trophy className="w-3.5 h-3.5" />
              {t.score}: {room.score}
            </span>
            {room.streak > 0 && (
              <span className="bw-pill bg-quizyellow text-ink">
                <Flame className="w-3.5 h-3.5 text-bash" />
                {room.streak}
              </span>
            )}
            {room.settings.mode === 'endless' ? (
              <span className="bw-pill bg-bash text-white">
                <Heart className="w-3.5 h-3.5 fill-current" />
                {room.livesRemaining}
              </span>
            ) : (
              <span className="bw-pill bg-[#F5F3FA] text-ink">
                {t.remaining}: {room.roundsRemaining}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {guesser && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-quizyellow border-2 border-ink text-xs font-extrabold text-ink">
                <Eye className="w-3.5 h-3.5" />
                <span>{t.guesserBadge}:</span>
                <span>
                  {guesser.avatarEmoji} {guesser.name}
                </span>
              </div>
            )}
            <button
              type="button"
              onClick={() => setPlayersModalOpen(true)}
              className={`bw-btn-ghost py-1 px-3 text-xs ${
                disconnectedPlayers.length > 0 ? 'border-bash text-bash bg-red-50' : ''
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              {t.managePlayers} ({room.players.filter((p) => p.connected).length}/{room.players.length})
            </button>
            {isHost && (
              <button
                type="button"
                onClick={() => setConfirmEndOpen(true)}
                className="bw-btn-bash py-1 px-3 text-xs"
              >
                <OctagonX className="w-3.5 h-3.5" />
                {t.endGame}
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmLeaveOpen(true)}
              className="bw-btn-ghost py-1 px-3 text-xs"
            >
              <LogOut className="w-3.5 h-3.5" />
              {t.leaveGame}
            </button>
          </div>
        </div>

        {/* Live Disconnected Players Alert Banner */}
        {disconnectedPlayers.length > 0 && (
          <div className="p-2.5 rounded-2xl bg-bash text-white border-2 border-ink space-y-1.5 text-xs font-extrabold">
            <div className="flex items-center gap-2 flex-wrap">
              <WifiOff className="w-4 h-4 shrink-0 animate-pulse" />
              <span>{t.disconnectedBanner}</span>
              {disconnectedPlayers.map((dp) => (
                <span
                  key={dp.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border-2 border-ink text-ink"
                >
                  <span>
                    {dp.avatarEmoji} {dp.name}
                  </span>
                  {dp.reconnectDeadline && (
                    <span className="px-1.5 py-0.2 rounded-full bg-red-100 text-bash border border-bash/40 text-[11px]">
                      ⏱ <ReconnectCountdown deadline={dp.reconnectDeadline} serverNow={room.serverNow} />
                    </span>
                  )}
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(dp.id)}
                      className="text-[11px] font-black text-ink bg-quizyellow hover:bg-quizyellowhover border border-ink rounded-full px-2 py-0.5 inline-flex items-center gap-0.5"
                    >
                      <UserX className="w-3 h-3" />
                      {t.kickPlayer}
                    </button>
                  )}
                </span>
              ))}
            </div>
            {room.pausedForReconnect && (
              <div className="px-2.5 py-1 rounded-xl bg-ink/25 border border-white/25 text-[11px] font-extrabold text-quizyellow">
                {t.pausedForReconnectBanner}
              </div>
            )}
          </div>
        )}

        <PhaseTimer
          phaseEndsAt={room.phaseEndsAt}
          serverNow={room.serverNow}
          totalSeconds={totalTimerSec}
        />
      </div>

      {/* ===================== PHASE 1: CLUE SUBMISSION ===================== */}
      {room.phase === 'CLUE_SUBMISSION' && (
        <div className="space-y-5">
          {isGuesser ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="bw-purple-card px-6 pb-8 pt-12 mt-6 text-center space-y-4"
            >
              <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">?</div>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                {t.guesserWaitingTitle}
                {isRefillMode && (
                  <span className="ms-2 inline-block text-sm px-3 py-0.5 rounded-full bg-quizyellow text-ink border-2 border-ink align-middle">
                    {t.refillAttempt} #{round.refillRound}
                  </span>
                )}
              </h2>
              <p className="text-white/90 font-semibold max-w-md mx-auto">
                {isRefillMode ? t.refillGuesserDesc : t.guesserWaitingDesc}
              </p>

              <div className="pt-2 flex flex-wrap justify-center gap-2">
                {activeGivers.map((g) => {
                  const count = round.submissionProgress[g.id] ?? 0;
                  const done = count >= round.cluesPerGiver;
                  return (
                    <span
                      key={g.id}
                      className={`bw-pill ${
                        done ? 'bg-mint text-ink' : 'bg-white text-ink'
                      }`}
                    >
                      <span>{g.avatarEmoji}</span>
                      <span>{g.name}</span>
                      <span>
                        {done
                          ? `✓`
                          : round.cluesPerGiver > 1
                          ? `${count}/${round.cluesPerGiver}`
                          : '...'}
                      </span>
                    </span>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <>
              {/* Signature Quiz-Time Purple Secret Word Card with Floating Yellow '?' Badge */}
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bw-purple-card px-6 pb-5 pt-9 mt-5 text-center"
              >
                <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">?</div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-quizyellow mb-1 flex items-center justify-center gap-1.5 flex-wrap">
                  <span>
                    {t.secretWordLabel}
                    {round.secretWord?.category ? ` • ${round.secretWord.category}` : ''}
                  </span>
                  {round.secretWord?.difficulty && (
                    <span
                      className={`px-2 py-0.5 rounded-full border border-ink text-[10px] font-black normal-case ${
                        round.secretWord.difficulty === 'easy'
                          ? 'bg-mint text-ink'
                          : round.secretWord.difficulty === 'hard'
                          ? 'bg-bash text-white'
                          : 'bg-quizyellow text-ink'
                      }`}
                    >
                      {round.secretWord.difficulty === 'easy'
                        ? t.difficultyEasy
                        : round.secretWord.difficulty === 'hard'
                        ? t.difficultyHard
                        : t.difficultyMedium}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-center gap-2.5 sm:gap-3 py-0.5 flex-wrap">
                  <span className="text-3xl sm:text-5xl font-black tracking-tight text-white break-words">
                    {round.secretWord?.word}
                  </span>
                  {round.secretWord?.word && (
                    <SearchWordButton
                      word={round.secretWord.word}
                      context={round.secretWord.packName || round.secretWord.category}
                      preferContext={Boolean(round.secretWord.packName)}
                      locale={locale}
                      size="md"
                      tone="on-purple"
                    />
                  )}
                </div>
                <div className="mt-3 flex justify-center">
                  <button
                    type="button"
                    onClick={onVoteSkipWord}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border-2 border-ink text-xs font-black shadow-card-sm transition-all hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none ${
                      hasVotedSkipWord
                        ? 'bg-quizyellow text-ink'
                        : 'bg-white/95 text-ink hover:bg-quizyellow'
                    }`}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{hasVotedSkipWord ? t.votedChangeWord : t.changeWordBtn}</span>
                    {skipWordThreshold > 1 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-quizpurple text-white text-[10px]">
                        {skipWordVotes.length}/{skipWordThreshold}
                      </span>
                    )}
                  </button>
                </div>
              </motion.div>

              {/* Clue Submission Form(s) — or Locked Surviving View during Refill */}
              {isRefillMode && !needsMyRefill ? (
                <div className="bw-card p-6 bg-mint/20 space-y-4 text-center">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-mint text-ink border-2 border-ink text-xs font-black">
                    <CheckCircle2 className="w-4 h-4" />
                    {t.refillAttempt} #{round.refillRound}
                  </div>
                  <h3 className="text-xl font-black text-ink">{t.refillSavedTitle}</h3>
                  <p className="text-sm font-semibold text-muted max-w-md mx-auto">
                    {t.refillSavedDesc}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {Array.from(mySubmittedSlots.entries()).map(([slot, val]) => (
                      <span
                        key={slot}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-quizyellow border-2 border-ink shadow-card-sm font-black text-lg text-ink"
                      >
                        <span>{val} ✅</span>
                        {val && <SearchWordButton word={val} locale={locale} size="xs" tone="on-yellow" />}
                      </span>
                    ))}
                  </div>
                  <div className="pt-3 border-t-2 border-ink/15 flex flex-wrap justify-center gap-2">
                    {activeGivers.map((g) => {
                      const count = round.submissionProgress[g.id] ?? 0;
                      const done = count >= round.cluesPerGiver;
                      return (
                        <span
                          key={g.id}
                          className={`bw-pill ${
                            done ? 'bg-mint text-ink' : 'bg-quizyellow text-ink'
                          }`}
                        >
                          {g.avatarEmoji} {g.name}: {done ? t.lockedClueBadge : t.writingStatus}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className={`bw-card p-5 sm:p-6 space-y-4 ${needsMyRefill ? 'bg-red-50' : ''}`}>
                  {needsMyRefill ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bw-pill bg-bash text-white">
                          {t.refillAttempt} #{round.refillRound}
                        </span>
                        <h3 className="text-base sm:text-lg font-black text-ink">
                          {t.refillTitle}
                        </h3>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-muted">
                        {t.refillSubtitle}
                      </p>
                      {burntUniqueWords.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-xs font-extrabold text-bash">
                            {t.burntWordsLabel}
                          </span>
                          {burntUniqueWords.map((w) => (
                            <span
                              key={w}
                              className="inline-flex items-center gap-1 text-xs font-black px-2.5 py-0.5 rounded-full bg-bash text-white border border-ink"
                            >
                              <span className="line-through">{w}</span>
                              <SearchWordButton word={w} locale={locale} size="xs" />
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <h3 className="text-base sm:text-lg font-black">
                      {round.cluesPerGiver > 1
                        ? `${t.writeTwoCluesPrompt} (${round.cluesPerGiver})`
                        : t.writeCluePrompt}
                    </h3>
                  )}

                  <div className="space-y-4">
                    {Array.from({ length: round.cluesPerGiver }).map((_, slotIdx) => {
                      const submittedVal = mySubmittedSlots.get(slotIdx);
                      const isLockedSlot = isRefillMode && !myPendingSlots.includes(slotIdx);

                      if (isLockedSlot) {
                        return (
                          <div
                            key={slotIdx}
                            className="p-3 rounded-xl bg-emerald-50 border-2 border-mint flex items-center justify-between"
                          >
                            <span className="text-xs font-extrabold text-emerald-900">
                              {t.clueSlot} #{slotIdx + 1}:{' '}
                              <span className="text-base font-black">{submittedVal}</span>
                            </span>
                            <span className="bw-pill bg-mint text-white">{t.lockedClueBadge}</span>
                          </div>
                        );
                      }

                      return (
                        <form
                          key={slotIdx}
                          onSubmit={(e) => handleClueSubmit(slotIdx, e)}
                          className="space-y-2"
                        >
                          {round.cluesPerGiver > 1 && (
                            <label className="text-xs font-extrabold text-stone-600">
                              {t.clueSlot} #{slotIdx + 1}
                            </label>
                          )}
                          <div className="flex flex-col sm:flex-row gap-2.5">
                            <input
                              ref={(el) => {
                                clueInputRefs.current[slotIdx] = el;
                              }}
                              type="text"
                              value={clueInputs[slotIdx] ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setClueInputs((prev) => {
                                  const next = [...prev];
                                  next[slotIdx] = val;
                                  return next;
                                });
                              }}
                              placeholder={submittedVal || t.cluePlaceholder}
                              className="bw-input text-lg flex-1"
                              autoComplete="off"
                            />
                            <button type="submit" className="bw-btn-mint px-6 py-3 shrink-0">
                              <Send className="w-4 h-4" />
                              {t.submitClue}
                            </button>
                          </div>

                          {clueErrors[slotIdx] && (
                            <p className="text-xs font-extrabold text-bash flex items-center gap-1">
                              <Zap className="w-3.5 h-3.5" /> {clueErrors[slotIdx]}
                            </p>
                          )}

                          {submittedVal && !clueErrors[slotIdx] && (
                            <p className="text-xs font-extrabold text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {t.clueSubmitted}: <span className="underline">{submittedVal}</span>
                            </p>
                          )}
                        </form>
                      );
                    })}
                  </div>

                  {/* Live team progress */}
                  <div className="pt-3 border-t-2 border-stone-100 flex flex-wrap gap-2">
                    {activeGivers.map((g) => {
                      const count = round.submissionProgress[g.id] ?? 0;
                      const done = count >= round.cluesPerGiver;
                      return (
                        <span
                          key={g.id}
                          className={`bw-pill ${
                            done ? 'bg-emerald-100 text-emerald-950' : 'bg-paper text-stone-500'
                          }`}
                        >
                          {g.avatarEmoji} {g.name}: {done ? t.submittedStatus : t.writingStatus}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================== PHASE 2: BASH REVIEW ===================== */}
      {room.phase === 'BASH_REVIEW' && (
        <div className="space-y-5">
          {isGuesser ? (
            <div className="bw-purple-card px-6 pb-8 pt-12 mt-6 text-center space-y-4">
              <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">💥</div>
              <h2 className="text-2xl font-black text-white">{t.reviewTitle}</h2>
              <p className="text-white/90 font-semibold max-w-md mx-auto">
                {t.guesserReviewWaitDesc}
              </p>
              {round.bashedCount > 0 && (
                <div className="inline-block px-4 py-2 rounded-2xl bg-bash text-white border-2 border-ink shadow-card-sm font-black">
                  {round.bashedCount} {t.bashedHiddenNotice}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="bw-purple-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-quizyellow mb-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>{t.secretWordLabel}:</span>
                    <span className="text-white">{round.secretWord?.word}</span>
                    {round.secretWord?.word && (
                      <SearchWordButton
                        word={round.secretWord.word}
                        context={round.secretWord.packName || round.secretWord.category}
                        preferContext={Boolean(round.secretWord.packName)}
                        locale={locale}
                        size="xs"
                        tone="on-purple"
                      />
                    )}
                  </div>
                  <h2 className="text-xl font-black text-white">{t.reviewTitle}</h2>
                  <p className="text-xs sm:text-sm text-white/85 font-semibold">
                    {t.reviewSubtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onMarkReviewReady}
                  className={
                    isMeReadyInReview
                      ? 'bw-btn-mint shrink-0'
                      : willTriggerRefill
                      ? 'bw-btn-amber shrink-0'
                      : 'bw-btn-primary shrink-0'
                  }
                >
                  <Check className="w-4 h-4" />
                  {isMeReadyInReview
                    ? t.waitingOthersReady
                    : willTriggerRefill
                    ? t.readyToRefill
                    : t.readyToReveal}{' '}
                  ({round.reviewReadyIds.length}/{activeGivers.length})
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {round.clues.map((clue) => (
                  <ClueCard
                    key={clue.id}
                    clue={clue}
                    author={playerMap.get(clue.playerId)}
                    locale={locale}
                    canReview={true}
                    youId={room.youId}
                    onToggleFlag={onToggleFlag}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================== PHASE 3: GUESSING ===================== */}
      {room.phase === 'GUESSING' && (
        <div className="space-y-5">
          {/* Header summary */}
          <div className="bw-purple-card px-5 pb-5 pt-9 mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">?</div>
            <div>
              <h2 className="text-xl font-black text-white">{t.guessPhaseTitle}</h2>
              {!isGuesser && round.secretWord && (
                <p className="text-sm font-extrabold text-quizyellow flex items-center gap-1.5 flex-wrap">
                  <span>{t.secretWordLabel}: {round.secretWord.word}</span>
                  <SearchWordButton
                    word={round.secretWord.word}
                    context={round.secretWord.packName || round.secretWord.category}
                    preferContext={Boolean(round.secretWord.packName)}
                    locale={locale}
                    size="xs"
                    tone="on-purple"
                  />
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="bw-pill bg-mint text-ink">
                {t.survivingClues}: {round.validCount}
              </span>
              {round.bashedCount + round.invalidCount > 0 && (
                <span className="bw-pill bg-bash text-white">
                  {round.bashedCount + round.invalidCount} {t.bashedHiddenNotice}
                </span>
              )}
            </div>
          </div>

          {/* Clue Cards */}
          {round.clues.length === 0 ? (
            <div className="bw-card p-8 text-center bg-bash/10 space-y-2">
              <div className="text-4xl">💥😱</div>
              <p className="text-base sm:text-lg font-black text-ink">{t.allBashedNotice}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {round.clues.map((clue) => (
                <ClueCard
                  key={clue.id}
                  clue={clue}
                  author={playerMap.get(clue.playerId)}
                  locale={locale}
                  youId={room.youId}
                  showAuthor={!isGuesser}
                />
              ))}
            </div>
          )}

          {/* Guesser Action Box or Spectator Banner */}
          {isGuesser ? (
            <form onSubmit={handleGuessSubmit} className="bw-card p-5 space-y-3 bg-white">
              <input
                type="text"
                value={guessInput}
                onChange={(e) => setGuessInput(e.target.value)}
                placeholder={t.guessPlaceholder}
                className="bw-input text-xl text-center font-black"
                autoFocus
                autoComplete="off"
              />
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="submit"
                  disabled={!guessInput.trim()}
                  className="bw-btn-mint flex-1 py-3 text-base"
                >
                  <Sparkles className="w-5 h-5" />
                  {t.submitGuess}
                </button>
                <button
                  type="button"
                  onClick={onPassGuess}
                  className="bw-btn-ghost sm:w-44 py-3 text-base"
                >
                  <SkipForward className="w-5 h-5" />
                  {t.passTurn}
                </button>
              </div>
            </form>
          ) : (
            <div className="bw-card p-5 text-center text-sm font-extrabold text-stone-600">
              {t.watchingGuesser}{' '}
              <span className="text-ink">
                {guesser?.avatarEmoji} {guesser?.name}
              </span>
              ...
            </div>
          )}
        </div>
      )}

      {/* ===================== PHASE 4: ROUND RESULT ===================== */}
      {room.phase === 'ROUND_RESULT' && (
        <div className="space-y-5">
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className={`bw-purple-card px-6 pb-7 pt-11 mt-6 text-center space-y-4 ${
              round.outcome === 'CORRECT'
                ? 'bg-quizpurple'
                : round.outcome === 'PASSED'
                ? 'bg-quizpurple'
                : 'bg-quizpurple'
            }`}
          >
            <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">
              {round.outcome === 'CORRECT' ? '🎉' : round.outcome === 'PASSED' ? '⏭️' : '😅'}
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white">
              {round.outcome === 'CORRECT'
                ? t.outcomeCorrect
                : round.outcome === 'PASSED'
                ? t.outcomePassed
                : round.outcome === 'TIMEOUT'
                ? t.outcomeTimeout
                : t.outcomeWrong}
            </h2>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <div className="px-6 py-3 rounded-2xl bg-quizyellow text-ink border-2 border-ink shadow-card-sm">
                <div className="text-[11px] font-extrabold opacity-80">{t.secretWordLabel}</div>
                <div className="flex items-center justify-center gap-2 mt-0.5">
                  <span className="text-3xl font-black">{round.secretWord?.word}</span>
                  {round.secretWord?.word && (
                    <SearchWordButton
                      word={round.secretWord.word}
                      context={round.secretWord.packName || round.secretWord.category}
                      preferContext={Boolean(round.secretWord.packName)}
                      locale={locale}
                      size="sm"
                      tone="on-yellow"
                    />
                  )}
                </div>
              </div>

              {round.guessText && (
                <div className="px-6 py-3 rounded-2xl bg-white text-ink border-2 border-ink shadow-card-sm">
                  <div className="text-[11px] font-bold text-muted">{t.guesserAnswered}</div>
                  <div className="flex items-center justify-center gap-2 mt-0.5">
                    <span className="text-3xl font-black">{round.guessText}</span>
                    <SearchWordButton word={round.guessText} locale={locale} size="sm" />
                  </div>
                </div>
              )}
            </div>

            {/* Close-guess team override button for clue-givers */}
            {!isGuesser && round.outcome === 'WRONG' && round.guessText && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOverrideAccept}
                  disabled={round.overrideAcceptedBy.includes(room.youId)}
                  className={closeGuessCandidate ? 'bw-btn-mint' : 'bw-btn-ghost text-sm'}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {round.overrideAcceptedBy.includes(room.youId)
                    ? `${t.overrideVoted} (${round.overrideAcceptedBy.length})`
                    : t.acceptCloseGuess}
                </button>
              </div>
            )}

            {/* Next Round Button */}
            <div className="pt-2">
              {isHost || isGuesser ? (
                <button type="button" onClick={onNextRound} className="bw-btn-amber px-8 py-3 text-base">
                  {room.settings.mode !== 'endless' && room.roundsRemaining <= 0
                    ? t.viewFinalResults
                    : room.settings.mode === 'endless' && room.livesRemaining <= 0
                    ? t.viewFinalResults
                    : t.nextRound}
                  <ArrowRight className={`w-5 h-5 ${locale === 'ar' ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <p className="inline-block text-xs sm:text-sm font-extrabold text-white bg-ink/25 border border-white/25 rounded-full px-4 py-1.5">
                  {t.waitingNextRound}
                </p>
              )}
            </div>
          </motion.div>

          {/* Reveal ALL Clues including BASHED ones! */}
          <div className="space-y-4">
            <h3 className="text-base font-black">{t.allCluesReveal}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {round.clues.map((clue) => (
                <ClueCard
                  key={clue.id}
                  clue={clue}
                  author={playerMap.get(clue.playerId)}
                  locale={locale}
                  youId={room.youId}
                  showAuthor={true}
                />
              ))}
            </div>

            {round.previousBashedClues.length > 0 && (
              <div className="space-y-2.5 pt-2">
                <h4 className="text-sm font-black text-bash">{t.replacedBashedSection}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {round.previousBashedClues.map((clue) => (
                    <ClueCard
                      key={clue.id}
                      clue={clue}
                      author={playerMap.get(clue.playerId)}
                      locale={locale}
                      youId={room.youId}
                      showAuthor={true}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Side-Docked Reaction Bar (Right Edge) */}
      <ReactionBar reactions={reactions} onSend={onSendReaction} />

      {/* Players & Host Kick Modal */}
      {playersModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setPlayersModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.managePlayers}
            className="bw-card w-full max-w-md p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-black flex items-center gap-2">
                <Users className="w-5 h-5 text-cobalt" />
                {t.managePlayers} ({room.players.length})
              </h3>
              <button
                type="button"
                onClick={() => setPlayersModalOpen(false)}
                className="w-8 h-8 rounded-xl border-2 border-ink hover:bg-[#F5F3FA] flex items-center justify-center text-ink"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 p-3 rounded-2xl border-2 ${
                    p.connected
                      ? 'bg-[#F5F3FA] border-ink'
                      : 'bg-red-50 border-bash'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlayerAvatar player={p} size="md" />
                    <div className="min-w-0">
                      <div className="font-extrabold text-sm truncate flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {p.id === room.youId && (
                          <span className="text-[10px] bg-cobalt text-white px-1.5 py-0.5 rounded-full">
                            {t.you}
                          </span>
                        )}
                        {p.isBot && (
                          <span className="text-[10px] bg-ink text-white px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5">
                            <Bot className="w-2.5 h-2.5" /> {t.botBadge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] font-bold">
                        {p.isHost && (
                          <span className="inline-flex items-center gap-0.5 text-amber-700">
                            <Crown className="w-3 h-3" /> {t.host}
                          </span>
                        )}
                        {round.guesserId === p.id && (
                          <span className="text-cobalt inline-flex items-center gap-0.5">
                            <Eye className="w-3 h-3" /> {t.guesserBadge}
                          </span>
                        )}
                        {!p.connected && (
                          <span className="text-bash inline-flex items-center gap-1">
                            <WifiOff className="w-3 h-3" /> {t.offline}
                            {p.reconnectDeadline && (
                              <span className="px-1.5 py-0.2 rounded-full bg-red-100 border border-bash/30">
                                (<ReconnectCountdown deadline={p.reconnectDeadline} serverNow={room.serverNow} />)
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isHost && p.id !== room.youId && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {!p.isBot && p.connected && (
                        <button
                          type="button"
                          onClick={() => onTransferHost(p.id)}
                          className="bw-btn-amber py-1 px-2.5 text-xs shrink-0"
                          title={t.makeHost}
                        >
                          <Crown className="w-3.5 h-3.5" />
                          {t.makeHost}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        className="bw-btn-bash py-1 px-2.5 text-xs shrink-0"
                      >
                        <UserX className="w-3.5 h-3.5" />
                        {t.kickPlayer}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Leave Game Confirmation Modal (All Players) */}
      {confirmLeaveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setConfirmLeaveOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.leaveGameConfirmTitle}
            className="bw-card w-full max-w-sm p-6 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-quizyellow border-2 border-ink flex items-center justify-center">
              <LogOut className="w-6 h-6 text-ink" />
            </div>
            <h3 className="text-lg font-black">{t.leaveGameConfirmTitle}</h3>
            <p className="text-sm font-semibold text-muted">{t.leaveGameConfirmDesc}</p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmLeaveOpen(false)}
                className="bw-btn-ghost text-sm flex-1"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmLeaveOpen(false);
                  onLeaveRoom();
                }}
                className="bw-btn-amber text-sm flex-1"
              >
                {t.confirmLeaveGame}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Host End-Game Confirmation Modal */}
      {confirmEndOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setConfirmEndOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.endGameConfirmTitle}
            className="bw-card w-full max-w-sm p-6 space-y-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 mx-auto rounded-full bg-bash border-2 border-ink flex items-center justify-center">
              <OctagonX className="w-6 h-6 text-white" />
            </div>
            <h3 className="text-lg font-black">{t.endGameConfirmTitle}</h3>
            <p className="text-sm font-semibold text-muted">{t.endGameConfirmDesc}</p>
            <div className="flex items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmEndOpen(false)}
                className="bw-btn-ghost text-sm flex-1"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={async () => {
                  setConfirmEndOpen(false);
                  await onEndGame();
                }}
                className="bw-btn-bash text-sm flex-1"
              >
                {t.confirmEndGame}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
