import { useEffect, useState } from 'react';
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
import { ReactionBar } from '../components/ReactionBar';

interface GameBoardProps {
  room: ProjectedRoomState;
  locale: Locale;
  reactions: ReactionEvent[];
  onSubmitClue: (text: string, slotIndex: number) => Promise<{ ok: boolean; errorCode?: string }>;
  onToggleFlag: (clueId: string, reason: FlagReason) => Promise<{ ok: boolean }>;
  onMarkReviewReady: () => Promise<{ ok: boolean }>;
  onSubmitGuess: (text: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onPassGuess: () => Promise<{ ok: boolean }>;
  onOverrideAccept: () => Promise<{ ok: boolean }>;
  onNextRound: () => Promise<{ ok: boolean }>;
  onEndGame: () => Promise<{ ok: boolean }>;
  onKickPlayer: (playerId: string) => Promise<{ ok: boolean }>;
  onReturnToLobby: () => Promise<{ ok: boolean }>;
  onLeaveRoom: () => void;
  onSendReaction: (emoji: string) => void;
}

export function GameBoard({
  room,
  locale,
  reactions,
  onSubmitClue,
  onToggleFlag,
  onMarkReviewReady,
  onSubmitGuess,
  onPassGuess,
  onOverrideAccept,
  onNextRound,
  onEndGame,
  onKickPlayer,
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

  const [clueInputs, setClueInputs] = useState<string[]>(['', '']);
  const [clueErrors, setClueErrors] = useState<(string | null)[]>([null, null]);
  const [guessInput, setGuessInput] = useState('');
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [playersModalOpen, setPlayersModalOpen] = useState(false);

  // Reset inputs when a new round or refill attempt starts
  useEffect(() => {
    setClueInputs(['', '']);
    setClueErrors([null, null]);
    setGuessInput('');
  }, [round?.roundNumber, round?.refillRound, round?.reclueUsed]);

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
          className="bw-card p-6 sm:p-8 text-center bg-gradient-to-b from-white to-orange-50/70"
        >
          <div className="w-16 h-16 mx-auto mb-3 rounded-3xl bg-gradient-to-br from-coral to-peach text-white shadow-coral flex items-center justify-center">
            <Trophy className="w-9 h-9" />
          </div>
          <h1 className="text-3xl font-black mb-4">{t.gameOverTitle}</h1>

          <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto mb-6">
            <div className="p-4 rounded-2xl bg-white border border-orange-200/80 shadow-card-sm">
              <div className="text-xs font-extrabold text-muted">{t.finalScore}</div>
              <div className="text-4xl font-black text-violet-600 font-display">
                {room.score}
                {room.settings.mode !== 'endless' && (
                  <span className="text-lg text-muted/50">/{room.settings.totalRounds}</span>
                )}
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-orange-200/80 shadow-card-sm">
              <div className="text-xs font-extrabold text-muted">{t.bestStreak}</div>
              <div className="text-4xl font-black text-coral font-display">
                {room.bestStreak} 🔥
              </div>
            </div>
          </div>

          {room.awards.length > 0 && (
            <div className="mb-6">
              <h2 className="text-sm font-black uppercase text-muted mb-3">
                {t.awardsTitle}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {room.awards.map((award) => {
                  const p = playerMap.get(award.playerId);
                  if (!p) return null;
                  return (
                    <div
                      key={award.code}
                      className="p-3 rounded-2xl bg-white border border-orange-200/80 shadow-card-sm flex items-center gap-3 text-start"
                    >
                      <span
                        className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl shrink-0 shadow-sm"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {p.avatarEmoji}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-black text-violet-600">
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
              <button type="button" onClick={onReturnToLobby} className="bw-btn-primary px-8 py-3">
                <RotateCcw className="w-5 h-5" />
                {t.playAgain}
              </button>
            ) : (
              <p className="text-sm font-bold text-stone-600">{t.waitingForHost}</p>
            )}
            <button type="button" onClick={onLeaveRoom} className="bw-btn-ghost px-5 py-3">
              <LogOut className="w-4 h-4" />
              {t.leaveRoom}
            </button>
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
                  className="p-3.5 rounded-2xl bg-orange-50/50 border border-orange-200/70 flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-display font-black text-muted/60">#{h.roundNumber}</span>
                    <span className="font-black text-base">{h.secretWord}</span>
                    <span className="text-xs font-bold text-muted">
                      ({g?.avatarEmoji} {g?.name})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs font-extrabold">
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800">
                      💥 {h.bashedCluesCount}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full ${
                        h.outcome === 'CORRECT'
                          ? 'bg-emerald-500 text-white'
                          : h.outcome === 'PASSED'
                          ? 'bg-amber-400 text-ink'
                          : 'bg-rose-500 text-white'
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
      </div>
    );
  }

  if (!round) return null;

  const activeGivers = room.players.filter((p) => p.connected && p.id !== round.guesserId);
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
    <div className="max-w-4xl mx-auto px-4 py-5 space-y-5">
      {/* Top HUD Bar */}
      <div className="bw-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="bw-pill bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-transparent font-display">
              {t.round} #{round.roundNumber}
            </span>
            <span className="bw-pill bg-emerald-50 border-emerald-200 text-emerald-900">
              <Trophy className="w-3.5 h-3.5 text-emerald-600" />
              {t.score}: {room.score}
            </span>
            {room.streak > 0 && (
              <span className="bw-pill bg-orange-50 border-orange-200 text-orange-800">
                <Flame className="w-3.5 h-3.5 text-coral" />
                {room.streak}
              </span>
            )}
            {room.settings.mode === 'endless' ? (
              <span className="bw-pill bg-rose-50 border-rose-200 text-rose-800">
                <Heart className="w-3.5 h-3.5 text-rose-500 fill-current" />
                {room.livesRemaining}
              </span>
            ) : (
              <span className="bw-pill bg-orange-50/70 text-muted">
                {t.remaining}: {room.roundsRemaining}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {guesser && (
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-gradient-to-r from-coral/15 to-peach/25 border border-orange-200 text-xs font-extrabold text-ink">
                <Eye className="w-3.5 h-3.5 text-coral" />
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
                disconnectedPlayers.length > 0 ? 'border-rose-400 text-rose-600 bg-rose-50' : ''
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
          <div className="p-2.5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-rose-900">
            <div className="flex items-center gap-2 flex-wrap">
              <WifiOff className="w-4 h-4 text-rose-500 shrink-0 animate-pulse" />
              <span>{t.disconnectedBanner}</span>
              {disconnectedPlayers.map((dp) => (
                <span
                  key={dp.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white border border-rose-200 text-rose-900"
                >
                  <span>
                    {dp.avatarEmoji} {dp.name}
                  </span>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(dp.id)}
                      className="text-[11px] font-black text-white bg-rose-500 hover:bg-rose-600 rounded-full px-2 py-0.5 inline-flex items-center gap-0.5"
                    >
                      <UserX className="w-3 h-3" />
                      {t.kickPlayer}
                    </button>
                  )}
                </span>
              ))}
            </div>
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
              className="bw-card p-8 text-center bg-gradient-to-b from-white to-orange-50/70 space-y-4"
            >
              <div className="w-16 h-16 mx-auto rounded-3xl bg-gradient-to-br from-coral to-peach text-white shadow-coral flex items-center justify-center">
                <HelpCircle className="w-9 h-9" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-black">
                {t.guesserWaitingTitle}
                {isRefillMode && (
                  <span className="ms-2 inline-block text-sm px-3 py-0.5 rounded-full bg-rose-500 text-white align-middle">
                    {t.refillAttempt} #{round.refillRound}
                  </span>
                )}
              </h2>
              <p className="text-muted font-semibold max-w-md mx-auto">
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
                        done ? 'bg-emerald-500 text-white border-transparent' : 'bg-white text-muted'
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
              {/* Secret Word Showcase */}
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="rounded-3xl p-6 sm:p-8 text-center bg-gradient-to-br from-coral to-peach text-white shadow-coral relative overflow-hidden"
              >
                <div className="text-xs font-extrabold uppercase tracking-wider opacity-90 mb-2">
                  {t.secretWordLabel}
                  {round.secretWord?.category ? ` • ${round.secretWord.category}` : ''}
                </div>
                <div className="text-4xl sm:text-6xl font-black tracking-tight py-1">
                  {round.secretWord?.word}
                </div>
              </motion.div>

              {/* Clue Submission Form(s) — or Locked Surviving View during Refill */}
              {isRefillMode && !needsMyRefill ? (
                <div className="bw-card p-6 bg-emerald-50/80 border-emerald-200 space-y-4 text-center">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500 text-white text-xs font-black">
                    <CheckCircle2 className="w-4 h-4" />
                    {t.refillAttempt} #{round.refillRound}
                  </div>
                  <h3 className="text-xl font-black text-emerald-950">{t.refillSavedTitle}</h3>
                  <p className="text-sm font-semibold text-emerald-900 max-w-md mx-auto">
                    {t.refillSavedDesc}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {Array.from(mySubmittedSlots.entries()).map(([slot, val]) => (
                      <span
                        key={slot}
                        className="px-4 py-2 rounded-2xl bg-white border border-emerald-200 shadow-card-sm font-black text-lg"
                      >
                        {val} ✅
                      </span>
                    ))}
                  </div>
                  <div className="pt-3 border-t border-emerald-200 flex flex-wrap justify-center gap-2">
                    {activeGivers.map((g) => {
                      const count = round.submissionProgress[g.id] ?? 0;
                      const done = count >= round.cluesPerGiver;
                      return (
                        <span
                          key={g.id}
                          className={`bw-pill ${
                            done ? 'bg-emerald-100 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          {g.avatarEmoji} {g.name}: {done ? t.lockedClueBadge : t.writingStatus}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className={`bw-card p-5 sm:p-6 space-y-4 ${needsMyRefill ? 'bg-rose-50/70 border-rose-200' : ''}`}>
                  {needsMyRefill ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bw-pill bg-rose-500 text-white border-transparent">
                          {t.refillAttempt} #{round.refillRound}
                        </span>
                        <h3 className="text-base sm:text-lg font-black text-rose-950">
                          {t.refillTitle}
                        </h3>
                      </div>
                      <p className="text-xs sm:text-sm font-semibold text-muted">
                        {t.refillSubtitle}
                      </p>
                      {burntUniqueWords.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-xs font-extrabold text-rose-600">
                            {t.burntWordsLabel}
                          </span>
                          {burntUniqueWords.map((w) => (
                            <span
                              key={w}
                              className="text-xs font-black px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 line-through"
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <h3 className="text-base sm:text-lg font-black">
                      {round.cluesPerGiver > 1 ? t.writeTwoCluesPrompt : t.writeCluePrompt}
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
            <div className="bw-card p-8 text-center bg-gradient-to-b from-white to-orange-50/70 space-y-4">
              <motion.div
                animate={{ rotate: [-4, 4, -4] }}
                transition={{ repeat: Infinity, duration: 1.4 }}
                className="text-5xl"
              >
                💥
              </motion.div>
              <h2 className="text-2xl font-black">{t.reviewTitle}</h2>
              <p className="text-muted font-semibold max-w-md mx-auto">
                {t.guesserReviewWaitDesc}
              </p>
              {round.bashedCount > 0 && (
                <div className="inline-block px-4 py-2 rounded-2xl bg-rose-500 text-white shadow-sm font-black">
                  {round.bashedCount} {t.bashedHiddenNotice}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="bw-card p-5 bg-rose-50/60 border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold text-coral mb-0.5">
                    {t.secretWordLabel}: <span className="text-ink">{round.secretWord?.word}</span>
                  </div>
                  <h2 className="text-xl font-black">{t.reviewTitle}</h2>
                  <p className="text-xs sm:text-sm text-muted font-semibold">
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
          <div className="bw-card p-5 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/60 border-emerald-200">
            <div>
              <h2 className="text-xl font-black">{t.guessPhaseTitle}</h2>
              {!isGuesser && round.secretWord && (
                <p className="text-sm font-extrabold text-coral">
                  {t.secretWordLabel}: {round.secretWord.word}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="bw-pill bg-emerald-500 text-white border-transparent">
                {t.survivingClues}: {round.validCount}
              </span>
              {round.bashedCount + round.invalidCount > 0 && (
                <span className="bw-pill bg-rose-500 text-white border-transparent">
                  {round.bashedCount + round.invalidCount} {t.bashedHiddenNotice}
                </span>
              )}
            </div>
          </div>

          {/* Clue Cards */}
          {round.clues.length === 0 ? (
            <div className="bw-card p-8 text-center bg-rose-50 border-rose-200 space-y-2">
              <div className="text-4xl">💥😱</div>
              <p className="text-base sm:text-lg font-black text-rose-950">{t.allBashedNotice}</p>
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
            <form onSubmit={handleGuessSubmit} className="bw-card p-5 space-y-3 bg-gradient-to-b from-white to-orange-50/70">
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
            className={`bw-card p-6 sm:p-8 text-center space-y-4 ${
              round.outcome === 'CORRECT'
                ? 'bg-emerald-50/80 border-emerald-200'
                : round.outcome === 'PASSED'
                ? 'bg-amber-50/80 border-amber-200'
                : 'bg-rose-50/80 border-rose-200'
            }`}
          >
            <h2 className="text-2xl sm:text-3xl font-black">
              {round.outcome === 'CORRECT'
                ? t.outcomeCorrect
                : round.outcome === 'PASSED'
                ? t.outcomePassed
                : round.outcome === 'TIMEOUT'
                ? t.outcomeTimeout
                : t.outcomeWrong}
            </h2>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <div className="px-6 py-3 rounded-2xl bg-gradient-to-br from-coral to-peach text-white shadow-coral">
                <div className="text-[11px] font-bold opacity-90">{t.secretWordLabel}</div>
                <div className="text-3xl font-black">{round.secretWord?.word}</div>
              </div>

              {round.guessText && (
                <div className="px-6 py-3 rounded-2xl bg-white text-ink border border-orange-200 shadow-card-sm">
                  <div className="text-[11px] font-bold text-muted">{t.guesserAnswered}</div>
                  <div className="text-3xl font-black">{round.guessText}</div>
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
                <button type="button" onClick={onNextRound} className="bw-btn-primary px-8 py-3 text-base">
                  {room.settings.mode !== 'endless' && room.roundsRemaining <= 0
                    ? t.viewFinalResults
                    : room.settings.mode === 'endless' && room.livesRemaining <= 0
                    ? t.viewFinalResults
                    : t.nextRound}
                  <ArrowRight className={`w-5 h-5 ${locale === 'ar' ? 'rotate-180' : ''}`} />
                </button>
              ) : (
                <p className="text-xs font-extrabold text-stone-500">{t.waitingNextRound}</p>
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

      {/* Reaction Bar */}
      <div className="pt-2">
        <ReactionBar reactions={reactions} onSend={onSendReaction} />
      </div>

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
                className="w-8 h-8 rounded-xl border border-orange-200 hover:bg-orange-50 flex items-center justify-center text-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between gap-2 p-3 rounded-2xl border ${
                    p.connected
                      ? 'bg-orange-50/50 border-orange-200/80'
                      : 'bg-rose-50 border-rose-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-9 h-9 rounded-2xl flex items-center justify-center text-lg shrink-0 shadow-sm"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {p.avatarEmoji}
                    </span>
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
                          <span className="text-bash inline-flex items-center gap-0.5">
                            <WifiOff className="w-3 h-3" /> {t.offline}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isHost && p.id !== room.youId && (
                    <button
                      type="button"
                      onClick={() => onKickPlayer(p.id)}
                      className="bw-btn-bash py-1 px-2.5 text-xs shrink-0"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      {t.kickPlayer}
                    </button>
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
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-coral/20 to-peach/30 flex items-center justify-center">
              <LogOut className="w-6 h-6 text-coral" />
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
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-100 flex items-center justify-center">
              <OctagonX className="w-6 h-6 text-rose-500" />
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
