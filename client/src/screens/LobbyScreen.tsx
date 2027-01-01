import { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Download,
  Pencil,
  Play,
  Settings,
  Trash2,
  Users,
  BookOpen,
  LogOut,
  X,
} from 'lucide-react';
import {
  AllBashedBehavior,
  DifficultyFilter,
  GameMode,
  Locale,
  PackLanguage,
  ProjectedRoomState,
  RoomSettings,
} from '@bashword/shared';
import { getT } from '../i18n';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ReconnectCountdown } from '../components/ReconnectCountdown';
import { CustomPackModal } from '../components/CustomPackModal';
import { PersonalPacksPanel } from '../components/PersonalPacksPanel';
import {
  deletePersonalPack,
  exportPackAsTextFile,
  loadPersonalPacks,
  PersonalWordPack,
  upsertPersonalPack,
} from '../lib/personalPacks';

interface LobbyScreenProps {
  room: ProjectedRoomState;
  locale: Locale;
  inDiscord?: boolean;
  discordUserId?: string;
  discordParticipantsCount?: number;
  onOpenDiscordInvite?: () => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => Promise<{ ok: boolean; errorCode?: string }>;
  onUploadPack: (
    name: string,
    lang: 'ar' | 'en',
    words: string[],
    personalPackId?: string
  ) => Promise<{ ok: boolean; errorCode?: string }>;
  onRemovePack: (packId: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onAddBot: () => Promise<{ ok: boolean; errorCode?: string }>;
  onKickPlayer: (playerId: string) => Promise<{ ok: boolean }>;
  onTransferHost: (playerId: string) => Promise<{ ok: boolean }>;
  onStartGame: () => Promise<{ ok: boolean; errorCode?: string }>;
  onLeaveRoom: () => void;
}

export function LobbyScreen({
  room,
  locale,
  inDiscord = false,
  discordUserId,
  discordParticipantsCount = 0,
  onOpenDiscordInvite,
  onUpdateSettings,
  onUploadPack,
  onRemovePack,
  onAddBot,
  onKickPlayer,
  onTransferHost,
  onStartGame,
  onLeaveRoom,
}: LobbyScreenProps) {
  const t = getT(locale);
  const me = room.players.find((p) => p.id === room.youId);
  const isHost = Boolean(me?.isHost);
  const connectedCount = room.players.filter((p) => p.connected).length;
  const ownerKey = discordUserId || me?.discordUserId || 'web-local';

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [editingPack, setEditingPack] = useState<PersonalWordPack | null>(null);
  const [personalPacks, setPersonalPacks] = useState<PersonalWordPack[]>(() =>
    loadPersonalPacks(ownerKey)
  );

  useEffect(() => {
    setPersonalPacks(loadPersonalPacks(ownerKey));
  }, [ownerKey]);

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  const handleStart = async () => {
    setError(null);
    const res = await onStartGame();
    if (!res.ok && res.errorCode) {
      setError((t.errors as Record<string, string>)[res.errorCode] || res.errorCode);
    }
  };

  const togglePack = (packId: string) => {
    if (!isHost) return;
    const current = room.settings.wordPackIds;
    const exists = current.includes(packId);
    const next = exists ? current.filter((id) => id !== packId) : [...current, packId];
    if (next.length === 0) return; // keep at least 1 pack selected
    onUpdateSettings({ wordPackIds: next });
  };

  const handleSaveCustomPack = async (params: {
    id?: string;
    name: string;
    lang: 'ar' | 'en';
    words: string[];
    addToRoom: boolean;
  }): Promise<string | null> => {
    setError(null);
    const { pack, all } = upsertPersonalPack(ownerKey, {
      id: params.id,
      name: params.name,
      lang: params.lang,
      words: params.words,
    });
    setPersonalPacks(all);

    const alreadyInRoom = room.availablePacks.some(
      (rp) => rp.ownerId === room.youId && rp.personalPackId === pack.id
    );
    if (params.addToRoom || alreadyInRoom) {
      const res = await onUploadPack(pack.name, pack.lang, pack.words, pack.id);
      if (!res.ok && res.errorCode) {
        return (t.errors as Record<string, string>)[res.errorCode] || res.errorCode;
      }
    }
    return null;
  };

  const handleDeletePersonalPack = async (pack: PersonalWordPack) => {
    const loaded = room.availablePacks.find(
      (rp) => rp.ownerId === room.youId && rp.personalPackId === pack.id
    );
    if (loaded) {
      await onRemovePack(loaded.id);
    }
    setPersonalPacks(deletePersonalPack(ownerKey, pack.id));
  };

  const handleTogglePersonalPackInRoom = async (
    pack: PersonalWordPack,
    loadedRoomPackId?: string
  ) => {
    setError(null);
    if (loadedRoomPackId) {
      await onRemovePack(loadedRoomPackId);
      return;
    }
    const res = await onUploadPack(pack.name, pack.lang, pack.words, pack.id);
    if (!res.ok && res.errorCode) {
      setError((t.errors as Record<string, string>)[res.errorCode] || res.errorCode);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-4 py-4 sm:py-6 space-y-4 sm:space-y-6">
      {/* Room Header Banner — Signature Purple Quiz Card */}
      <div className="bw-purple-card p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3.5 sm:gap-4">
        <div className="flex items-center gap-3 sm:gap-4 w-full sm:w-auto justify-center sm:justify-start">
          <div className="px-4 sm:px-5 py-2 rounded-2xl bg-quizyellow text-ink border-2 border-ink shadow-card-sm text-center shrink-0">
            <div className="text-[10px] font-black uppercase opacity-80">{t.roomCode}</div>
            <div className="font-display text-2xl sm:text-3xl font-black tracking-widest" dir="ltr">
              {room.code}
            </div>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black text-white">{t.lobbyTitle}</h1>
              {inDiscord && (
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-mint text-ink border-2 border-ink">
                  🎮 {t.discordBadge}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-white/85 font-bold">
              {connectedCount} / 12 {t.players}
              {inDiscord && discordParticipantsCount > 0
                ? ` • ${discordParticipantsCount} ${t.discordVoiceCount}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-center sm:justify-end">
          {inDiscord && onOpenDiscordInvite ? (
            <button type="button" onClick={onOpenDiscordInvite} className="bw-btn-amber text-xs sm:text-sm flex-1 sm:flex-none">
              <Users className="w-4 h-4" />
              {t.discordInvite}
            </button>
          ) : (
            <button type="button" onClick={handleCopyInvite} className="bw-btn-amber text-xs sm:text-sm flex-1 sm:flex-none">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? t.copied : t.copyInvite}
            </button>
          )}
          {!inDiscord && (
            <button type="button" onClick={onLeaveRoom} className="bw-btn-ghost text-xs sm:text-sm flex-1 sm:flex-none">
              <LogOut className="w-4 h-4" />
              {t.leaveRoom}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-2xl bg-bash text-white border-2 border-ink font-extrabold text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Players Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bw-card p-5">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="text-lg font-black flex items-center gap-2">
                <Users className="w-5 h-5 text-cobalt" />
                {t.players} ({connectedCount})
              </h2>
              {isHost && room.players.length < 12 && (
                <button
                  type="button"
                  onClick={onAddBot}
                  className="bw-btn-ghost py-1.5 px-3 text-xs"
                >
                  <Bot className="w-4 h-4 text-cobalt" />
                  {t.addBot}
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between p-3 rounded-2xl border-2 ${
                    p.connected
                      ? 'bg-[#F5F3FA] border-ink'
                      : 'bg-stone-100 border-stone-300 opacity-65'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar player={p} size="md" />
                    <div className="min-w-0">
                      <div className="font-extrabold truncate flex items-center gap-1.5">
                        <span>{p.name}</span>
                        {p.id === room.youId && (
                          <span className="text-[10px] bg-quizpurple text-white border border-ink px-2 py-0.5 rounded-full">
                            {t.you}
                          </span>
                        )}
                        {p.isBot && (
                          <span className="text-[10px] bg-quizyellow text-ink border border-ink px-2 py-0.5 rounded-full inline-flex items-center gap-0.5">
                            <Bot className="w-3 h-3" /> {t.botBadge}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-muted">
                        {p.isHost && (
                          <span className="inline-flex items-center gap-1 text-quizpurple">
                            <Crown className="w-3.5 h-3.5" /> {t.host}
                          </span>
                        )}
                        {p.isBot && p.botPersonality && (
                          <span className="text-ink/70">
                            {t.botPersonality[p.botPersonality]}
                          </span>
                        )}
                        {!p.connected && (
                          <span className="text-bash inline-flex items-center gap-1">
                            {t.offline}
                            {p.reconnectDeadline && (
                              <span>
                                (<ReconnectCountdown deadline={p.reconnectDeadline} serverNow={room.serverNow} />)
                              </span>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {isHost && p.id !== room.youId && (
                    <div className="flex items-center gap-1 shrink-0">
                      {!p.isBot && p.connected && (
                        <button
                          type="button"
                          onClick={() => onTransferHost(p.id)}
                          className="p-2 rounded-lg text-amber-600 hover:bg-quizyellow/40 transition-colors"
                          title={t.makeHost}
                        >
                          <Crown className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onKickPlayer(p.id)}
                        className="p-2 rounded-lg text-stone-400 hover:text-bash hover:bg-red-50 transition-colors"
                        title={t.kickPlayer}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {connectedCount < 2 && (
              <div className="mt-4 p-3 rounded-2xl bg-quizyellow/45 border-2 border-ink text-ink text-xs font-extrabold">
                {t.minPlayersHint}
              </div>
            )}

            <div className="mt-5">
              {isHost ? (
                <button
                  type="button"
                  disabled={connectedCount < 2}
                  onClick={handleStart}
                  className="bw-btn-amber w-full py-3.5 text-base"
                >
                  <Play className="w-5 h-5 fill-current" />
                  {t.startGame}
                </button>
              ) : (
                <div className="text-center p-3 rounded-2xl bg-[#F5F3FA] border-2 border-dashed border-ink/40 text-sm font-bold text-muted">
                  {t.waitingForHost}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Settings Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bw-card p-5 space-y-5">
            <h2 className="text-lg font-black flex items-center gap-2">
              <Settings className="w-5 h-5 text-cobalt" />
              {t.roomSettings}
            </h2>

            {/* Language & Mode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-extrabold text-muted mb-1.5">
                  {t.packLanguage}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['ar', 'en', 'mixed'] as PackLanguage[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ language: lang })}
                      className={`min-h-[40px] py-2 px-2 rounded-xl border-2 text-xs font-extrabold transition-all flex items-center justify-center text-center whitespace-nowrap ${
                        room.settings.language === lang
                          ? 'bg-quizpurple text-white border-ink shadow-card-sm'
                          : 'bg-[#F5F3FA] border-ink/25 text-ink hover:border-ink'
                      }`}
                    >
                      {lang === 'ar' ? t.langAr : lang === 'en' ? t.langEn : t.langMixed}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-muted mb-1.5">
                  {t.gameMode}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['classic', 'endless', 'blitz'] as GameMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ mode })}
                      className={`min-h-[40px] py-2 px-2 rounded-xl border-2 text-xs font-extrabold transition-all flex items-center justify-center text-center whitespace-nowrap ${
                        room.settings.mode === mode
                          ? 'bg-quizyellow text-ink border-ink shadow-card-sm'
                          : 'bg-[#F5F3FA] border-ink/25 text-ink hover:border-ink'
                      }`}
                    >
                      {mode === 'classic'
                        ? t.modeClassic
                        : mode === 'endless'
                        ? t.modeEndless
                        : t.modeBlitz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Word Difficulty Level (All / Easy / Moderate / Hard) */}
            <div>
              <label className="block text-xs font-extrabold text-muted mb-1.5">
                {t.wordDifficultyLabel}
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'all', label: t.difficultyAll, active: 'bg-quizpurple text-white' },
                    { id: 'easy', label: t.difficultyEasy, active: 'bg-mint text-ink' },
                    { id: 'medium', label: t.difficultyMedium, active: 'bg-quizyellow text-ink' },
                    { id: 'hard', label: t.difficultyHard, active: 'bg-bash text-white' },
                  ] as Array<{ id: DifficultyFilter; label: string; active: string }>
                ).map((lvl) => {
                  const isActive = (room.settings.difficulty ?? 'all') === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ difficulty: lvl.id })}
                      className={`min-h-[40px] py-2 px-2 rounded-xl border-2 text-xs font-extrabold transition-all flex items-center justify-center text-center whitespace-nowrap ${
                        isActive
                          ? `${lvl.active} border-ink shadow-card-sm`
                          : 'bg-[#F5F3FA] border-ink/25 text-ink hover:border-ink'
                      }`}
                    >
                      {lvl.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Numeric Sliders/Selects — clean 2-col mobile / 3-col desktop grid with aligned selects */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {room.settings.mode === 'endless' ? (
                <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/60 flex flex-col justify-between gap-2">
                  <label className="block text-xs font-extrabold text-muted leading-tight">
                    {t.livesCount}
                  </label>
                  <select
                    disabled={!isHost}
                    value={room.settings.maxLives}
                    onChange={(e) => onUpdateSettings({ maxLives: Number(e.target.value) })}
                    className="w-full bg-white border-2 border-ink rounded-xl px-2.5 py-1.5 text-sm font-black"
                  >
                    {[1, 2, 3, 5, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} ❤️
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/60 flex flex-col justify-between gap-2">
                  <label className="block text-xs font-extrabold text-muted leading-tight">
                    {t.roundsCount}
                  </label>
                  <select
                    disabled={!isHost}
                    value={room.settings.totalRounds}
                    onChange={(e) => onUpdateSettings({ totalRounds: Number(e.target.value) })}
                    className="w-full bg-white border-2 border-ink rounded-xl px-2.5 py-1.5 text-sm font-black"
                  >
                    {[5, 8, 10, 13, 15, 20].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/60 flex flex-col justify-between gap-2">
                <label className="block text-xs font-extrabold text-muted leading-tight">
                  {t.cluesPerPlayerLabel}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.cluesPerPlayer ?? 0}
                  onChange={(e) => onUpdateSettings({ cluesPerPlayer: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2.5 py-1.5 text-sm font-black"
                >
                  <option value={0}>{t.cluesAutoOption}</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/60 flex flex-col justify-between gap-2">
                <label className="block text-xs font-extrabold text-muted leading-tight">
                  {t.clueTimer}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.clueTimeSec}
                  onChange={(e) => onUpdateSettings({ clueTimeSec: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2.5 py-1.5 text-sm font-black"
                >
                  {[0, 20, 30, 45, 60, 90].map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? t.noTimer : `${s}s`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/60 flex flex-col justify-between gap-2">
                <label className="block text-xs font-extrabold text-muted leading-tight">
                  {t.reviewTimer}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.reviewTimeSec}
                  onChange={(e) => onUpdateSettings({ reviewTimeSec: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2.5 py-1.5 text-sm font-black"
                >
                  {[0, 15, 25, 40].map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? t.noTimer : `${s}s`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/60 flex flex-col justify-between gap-2 col-span-2 sm:col-span-1">
                <label className="block text-xs font-extrabold text-muted leading-tight">
                  {t.guessTimer}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.guessTimeSec}
                  onChange={(e) => onUpdateSettings({ guessTimeSec: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2.5 py-1.5 text-sm font-black"
                >
                  {[0, 20, 45, 60, 90].map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? t.noTimer : `${s}s`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Switches */}
            <div className="space-y-2.5">
              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40 cursor-pointer">
                <span className="text-xs sm:text-sm font-bold leading-snug">{t.replaceBashedToggle}</span>
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={room.settings.replaceBashedClues}
                  onChange={(e) =>
                    onUpdateSettings({ replaceBashedClues: e.target.checked })
                  }
                  className="w-5 h-5 shrink-0 accent-quizpurple"
                />
              </label>

              {(room.settings.cluesPerPlayer ?? 0) === 0 && (
                <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40 cursor-pointer">
                  <span className="text-xs sm:text-sm font-bold leading-snug">{t.duoCluesToggle}</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.allowTwoCluesForThreePlayers}
                    onChange={(e) =>
                      onUpdateSettings({ allowTwoCluesForThreePlayers: e.target.checked })
                    }
                    className="w-5 h-5 shrink-0 accent-quizpurple"
                  />
                </label>
              )}

              {room.settings.mode !== 'endless' && (
                <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40 cursor-pointer">
                  <span className="text-xs sm:text-sm font-bold leading-snug">{t.wrongPenaltyToggle}</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.wrongGuessPenalty}
                    onChange={(e) => onUpdateSettings({ wrongGuessPenalty: e.target.checked })}
                    className="w-5 h-5 shrink-0 accent-bash"
                  />
                </label>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40">
                <span className="text-xs sm:text-sm font-bold">{t.allBashedLabel}</span>
                <select
                  disabled={!isHost}
                  value={room.settings.allBashedBehavior}
                  onChange={(e) =>
                    onUpdateSettings({ allBashedBehavior: e.target.value as AllBashedBehavior })
                  }
                  className="w-full sm:w-auto bg-white border-2 border-ink rounded-xl px-3 py-1.5 text-xs font-extrabold"
                >
                  <option value="free_pass">{t.allBashedFreePass}</option>
                  <option value="reclue">{t.allBashedReclue}</option>
                  <option value="blind_guess">{t.allBashedBlind}</option>
                </select>
              </div>
            </div>

            {/* Word Packs */}
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-black flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-cobalt" />
                    {t.wordPacks}
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {room.availablePacks.map((pack) => {
                    const selected = room.settings.wordPackIds.includes(pack.id);
                    const isOwner = Boolean(pack.isCustom && pack.ownerId === room.youId);
                    const ownedPersonal = isOwner
                      ? personalPacks.find((pp) => pp.id === pack.personalPackId)
                      : undefined;
                    const canRemoveFromRoom = Boolean(
                      pack.isCustom && (isHost || pack.ownerId === room.youId)
                    );
                    return (
                      <div
                        key={pack.id}
                        className={`relative text-start p-3.5 rounded-2xl border-2 transition-all ${
                          selected
                            ? 'bg-quizyellow border-ink shadow-card-sm'
                            : 'bg-white border-ink/25 opacity-85 hover:border-ink'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!isHost}
                          onClick={() => togglePack(pack.id)}
                          className="w-full text-start disabled:cursor-default"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-extrabold text-sm text-ink truncate">
                              {locale === 'ar' ? pack.nameAr : pack.nameEn}
                            </span>
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink shrink-0 ${
                                selected ? 'bg-quizpurple text-white' : 'bg-[#F5F3FA] text-muted'
                              }`}
                            >
                              {pack.count}
                            </span>
                          </div>
                          <p className="text-[11px] text-ink/75 font-semibold line-clamp-2">
                            {locale === 'ar' ? pack.descriptionAr : pack.descriptionEn}
                          </p>
                        </button>
                        {(ownedPersonal || canRemoveFromRoom) && (
                          <div className="mt-2 pt-1.5 border-t border-ink/15 flex items-center gap-2 flex-wrap">
                            {ownedPersonal && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingPack(ownedPersonal);
                                    setShowCustomModal(true);
                                  }}
                                  className="inline-flex items-center gap-1 text-[10px] font-black text-ink hover:underline"
                                >
                                  <Pencil className="w-3 h-3" />
                                  {t.editPersonalPack}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => exportPackAsTextFile(ownedPersonal)}
                                  className="inline-flex items-center gap-1 text-[10px] font-black text-quizpurple hover:underline"
                                >
                                  <Download className="w-3 h-3" />
                                  {t.exportPersonalPack}
                                </button>
                              </>
                            )}
                            {canRemoveFromRoom && (
                              <button
                                type="button"
                                onClick={() => onRemovePack(pack.id)}
                                className="inline-flex items-center gap-1 text-[10px] font-black text-bash hover:underline"
                              >
                                <X className="w-3 h-3" />
                                {locale === 'ar' ? 'إزالة من الغرفة' : 'Remove from room'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Every Player's Own Saved Personal Packs */}
              <PersonalPacksPanel
                locale={locale}
                packs={personalPacks}
                roomPacks={room.availablePacks}
                youId={room.youId}
                onCreateNew={() => {
                  setEditingPack(null);
                  setShowCustomModal(true);
                }}
                onEdit={(pack) => {
                  setEditingPack(pack);
                  setShowCustomModal(true);
                }}
                onExport={(pack) => exportPackAsTextFile(pack)}
                onDelete={handleDeletePersonalPack}
                onToggleInRoom={handleTogglePersonalPackInRoom}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Custom Pack + AI Prompt Modal */}
      {showCustomModal && (
        <CustomPackModal
          key={editingPack?.id || 'new-pack'}
          open={showCustomModal}
          locale={locale}
          inDiscord={inDiscord}
          initialPack={editingPack}
          onClose={() => {
            setShowCustomModal(false);
            setEditingPack(null);
          }}
          onSave={handleSaveCustomPack}
        />
      )}
    </div>
  );
}
