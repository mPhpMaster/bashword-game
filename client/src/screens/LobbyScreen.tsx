import { useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Play,
  Plus,
  Settings,
  Trash2,
  Users,
  BookOpen,
  LogOut,
} from 'lucide-react';
import {
  AllBashedBehavior,
  GameMode,
  Locale,
  PackLanguage,
  ProjectedRoomState,
  RoomSettings,
} from '@bashword/shared';
import { getT } from '../i18n';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { ReconnectCountdown } from '../components/ReconnectCountdown';

interface LobbyScreenProps {
  room: ProjectedRoomState;
  locale: Locale;
  inDiscord?: boolean;
  discordParticipantsCount?: number;
  onOpenDiscordInvite?: () => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => Promise<{ ok: boolean; errorCode?: string }>;
  onUploadPack: (name: string, lang: 'ar' | 'en', words: string[]) => Promise<{ ok: boolean; errorCode?: string }>;
  onAddBot: () => Promise<{ ok: boolean; errorCode?: string }>;
  onKickPlayer: (playerId: string) => Promise<{ ok: boolean }>;
  onStartGame: () => Promise<{ ok: boolean; errorCode?: string }>;
  onLeaveRoom: () => void;
}

export function LobbyScreen({
  room,
  locale,
  inDiscord = false,
  discordParticipantsCount = 0,
  onOpenDiscordInvite,
  onUpdateSettings,
  onUploadPack,
  onAddBot,
  onKickPlayer,
  onStartGame,
  onLeaveRoom,
}: LobbyScreenProps) {
  const t = getT(locale);
  const me = room.players.find((p) => p.id === room.youId);
  const isHost = Boolean(me?.isHost);
  const connectedCount = room.players.filter((p) => p.connected).length;

  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customLang, setCustomLang] = useState<'ar' | 'en'>(locale === 'ar' ? 'ar' : 'en');
  const [customWordsText, setCustomWordsText] = useState('');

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

  const handleSaveCustomPack = async (e: React.FormEvent) => {
    e.preventDefault();
    const words = customWordsText
      .split(/\r?\n|,|،/)
      .map((w) => w.trim())
      .filter(Boolean);
    const res = await onUploadPack(customName || 'Custom Pack', customLang, words);
    if (res.ok) {
      setCustomName('');
      setCustomWordsText('');
      setShowCustomModal(false);
    } else if (res.errorCode) {
      setError((t.errors as Record<string, string>)[res.errorCode] || res.errorCode);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      {/* Room Header Banner — Signature Purple Quiz Card */}
      <div className="bw-purple-card p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="px-5 py-2 rounded-2xl bg-quizyellow text-ink border-2 border-ink shadow-card-sm text-center">
            <div className="text-[10px] font-black uppercase opacity-80">{t.roomCode}</div>
            <div className="font-display text-3xl font-black tracking-widest" dir="ltr">
              {room.code}
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-black text-white">{t.lobbyTitle}</h1>
              {inDiscord && (
                <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-mint text-ink border-2 border-ink">
                  🎮 {t.discordBadge}
                </span>
              )}
            </div>
            <p className="text-sm text-white/85 font-bold">
              {connectedCount} / 12 {t.players}
              {inDiscord && discordParticipantsCount > 0
                ? ` • ${discordParticipantsCount} ${t.discordVoiceCount}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-center">
          {inDiscord && onOpenDiscordInvite ? (
            <button type="button" onClick={onOpenDiscordInvite} className="bw-btn-amber text-sm">
              <Users className="w-4 h-4" />
              {t.discordInvite}
            </button>
          ) : (
            <button type="button" onClick={handleCopyInvite} className="bw-btn-amber text-sm">
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? t.copied : t.copyInvite}
            </button>
          )}
          {!inDiscord && (
            <button type="button" onClick={onLeaveRoom} className="bw-btn-ghost text-sm">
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
                    <button
                      type="button"
                      onClick={() => onKickPlayer(p.id)}
                      className="p-2 rounded-lg text-stone-400 hover:text-bash hover:bg-red-50 transition-colors"
                      title="Remove player"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-extrabold text-stone-600 mb-1.5">
                  {t.packLanguage}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['ar', 'en', 'mixed'] as PackLanguage[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      disabled={!isHost}
                      onClick={() => onUpdateSettings({ language: lang })}
                      className={`py-2 px-2 rounded-xl border-2 text-xs font-extrabold transition-all ${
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
                      className={`py-2 px-2 rounded-xl border-2 text-xs font-extrabold transition-all ${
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

            {/* Numeric Sliders/Selects */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {room.settings.mode === 'endless' ? (
                <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/70">
                  <label className="block text-[11px] font-extrabold text-muted mb-1">
                    {t.livesCount}
                  </label>
                  <select
                    disabled={!isHost}
                    value={room.settings.maxLives}
                    onChange={(e) => onUpdateSettings({ maxLives: Number(e.target.value) })}
                    className="w-full bg-white border-2 border-ink rounded-xl px-2 py-1 text-sm font-black"
                  >
                    {[1, 2, 3, 5, 7].map((n) => (
                      <option key={n} value={n}>
                        {n} ❤️
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/70">
                  <label className="block text-[11px] font-extrabold text-muted mb-1">
                    {t.roundsCount}
                  </label>
                  <select
                    disabled={!isHost}
                    value={room.settings.totalRounds}
                    onChange={(e) => onUpdateSettings({ totalRounds: Number(e.target.value) })}
                    className="w-full bg-white border-2 border-ink rounded-xl px-2 py-1 text-sm font-black"
                  >
                    {[5, 8, 10, 13, 15, 20].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/70">
                <label className="block text-[11px] font-extrabold text-muted mb-1">
                  {t.clueTimer}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.clueTimeSec}
                  onChange={(e) => onUpdateSettings({ clueTimeSec: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2 py-1 text-sm font-black"
                >
                  {[0, 20, 30, 45, 60, 90].map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? t.noTimer : `${s}s`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/70">
                <label className="block text-[11px] font-extrabold text-muted mb-1">
                  {t.reviewTimer}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.reviewTimeSec}
                  onChange={(e) => onUpdateSettings({ reviewTimeSec: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2 py-1 text-sm font-black"
                >
                  {[0, 15, 25, 40].map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? t.noTimer : `${s}s`}
                    </option>
                  ))}
                </select>
              </div>

              <div className="p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/70">
                <label className="block text-[11px] font-extrabold text-muted mb-1">
                  {t.guessTimer}
                </label>
                <select
                  disabled={!isHost}
                  value={room.settings.guessTimeSec}
                  onChange={(e) => onUpdateSettings({ guessTimeSec: Number(e.target.value) })}
                  className="w-full bg-white border-2 border-ink rounded-xl px-2 py-1 text-sm font-black"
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
                <span className="text-xs sm:text-sm font-bold">{t.replaceBashedToggle}</span>
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={room.settings.replaceBashedClues}
                  onChange={(e) =>
                    onUpdateSettings({ replaceBashedClues: e.target.checked })
                  }
                  className="w-5 h-5 accent-quizpurple"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40 cursor-pointer">
                <span className="text-xs sm:text-sm font-bold">{t.duoCluesToggle}</span>
                <input
                  type="checkbox"
                  disabled={!isHost}
                  checked={room.settings.allowTwoCluesForThreePlayers}
                  onChange={(e) =>
                    onUpdateSettings({ allowTwoCluesForThreePlayers: e.target.checked })
                  }
                  className="w-5 h-5 accent-quizpurple"
                />
              </label>

              {room.settings.mode !== 'endless' && (
                <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/40 cursor-pointer">
                  <span className="text-xs sm:text-sm font-bold">{t.wrongPenaltyToggle}</span>
                  <input
                    type="checkbox"
                    disabled={!isHost}
                    checked={room.settings.wrongGuessPenalty}
                    onChange={(e) => onUpdateSettings({ wrongGuessPenalty: e.target.checked })}
                    className="w-5 h-5 accent-bash"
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
                  className="bg-white border-2 border-ink rounded-xl px-3 py-1 text-xs font-extrabold"
                >
                  <option value="free_pass">{t.allBashedFreePass}</option>
                  <option value="reclue">{t.allBashedReclue}</option>
                  <option value="blind_guess">{t.allBashedBlind}</option>
                </select>
              </div>
            </div>

            {/* Word Packs */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-black flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-cobalt" />
                  {t.wordPacks}
                </label>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => setShowCustomModal(true)}
                    className="text-xs font-extrabold text-cobalt hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {t.addCustomPack}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {room.availablePacks.map((pack) => {
                  const selected = room.settings.wordPackIds.includes(pack.id);
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      disabled={!isHost}
                      onClick={() => togglePack(pack.id)}
                      className={`text-start p-3.5 rounded-2xl border-2 transition-all ${
                        selected
                          ? 'bg-quizyellow border-ink shadow-card-sm'
                          : 'bg-white border-ink/25 opacity-80 hover:border-ink'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-extrabold text-sm text-ink">
                          {locale === 'ar' ? pack.nameAr : pack.nameEn}
                        </span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded-full border border-ink ${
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
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Custom Pack Modal */}
      {showCustomModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4"
          onClick={() => setShowCustomModal(false)}
        >
          <form
            onSubmit={handleSaveCustomPack}
            onClick={(e) => e.stopPropagation()}
            className="bw-card w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-lg font-black">{t.addCustomPack}</h3>
            <div>
              <label className="block text-xs font-extrabold mb-1">{t.customPackName}</label>
              <input
                type="text"
                required
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="bw-input"
              />
            </div>
            <div className="flex gap-2">
              {(['ar', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setCustomLang(l)}
                  className={`flex-1 py-2 rounded-xl border-2 text-xs font-extrabold ${
                    customLang === l
                      ? 'bg-quizpurple text-white border-ink shadow-card-sm'
                      : 'bg-[#F5F3FA] border-ink/30'
                  }`}
                >
                  {l === 'ar' ? t.langAr : t.langEn}
                </button>
              ))}
            </div>
            <div>
              <label className="block text-xs font-extrabold mb-1">{t.customPackWords}</label>
              <textarea
                rows={6}
                required
                value={customWordsText}
                onChange={(e) => setCustomWordsText(e.target.value)}
                placeholder={locale === 'ar' ? 'قهوة\nشاطئ\nصاروخ' : 'Coffee\nBeach\nRocket'}
                className="bw-input text-sm"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="bw-btn-ghost text-sm"
              >
                {t.cancel}
              </button>
              <button type="submit" className="bw-btn-mint text-sm">
                {t.savePack}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
