import { useEffect, useState } from 'react';
import { BookOpen, Globe, RotateCcw, LogOut, Volume2, VolumeX } from 'lucide-react';
import { Locale } from '@bashword/shared';
import { getT } from './i18n';
import { sound } from './lib/sound';
import { useBashwordSocket } from './hooks/useSocket';
import { HomeScreen } from './screens/HomeScreen';
import { LobbyScreen } from './screens/LobbyScreen';
import { GameBoard } from './screens/GameBoard';
import { RulesModal } from './components/RulesModal';
import { WordLookupModal } from './components/WordLookupModal';

export function App() {
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = localStorage.getItem('bashword_locale');
    return saved === 'ar' ? 'ar' : 'en';
  });
  const [muted, setMuted] = useState(() => sound.muted);
  const [rulesOpen, setRulesOpen] = useState(false);

  const socket = useBashwordSocket();
  const t = getT(locale);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.title =
      locale === 'ar'
        ? 'Bashword — لعبة الكلمات التعاونية'
        : 'Bashword — Co-operative Party Word Game';
    try {
      localStorage.setItem('bashword_locale', locale);
    } catch {
      // ignore
    }
  }, [locale]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    sound.setMuted(next);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Compact Non-Sticky Header (never covers game cards when scrolling in Discord) */}
      <header className="relative z-20 bg-white/95 border-b-2 border-ink">
        <div className="max-w-5xl mx-auto px-4 h-12 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2" dir="ltr">
            <span className="font-display font-black text-xl tracking-wide bw-3d-title-sm">
              BASHWORD
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="bw-btn-ghost py-1 px-2.5 text-xs"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.howToPlay}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="bw-btn-ghost py-1 px-2 text-xs"
              aria-label="Toggle Sound"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-bash" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setLocale((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="bw-btn-amber py-1 px-2.5 text-xs font-display"
            >
              <Globe className="w-3.5 h-3.5" />
              {locale === 'ar' ? 'EN' : 'عربي'}
            </button>
          </div>
        </div>
      </header>

      {/* Toast Stack */}
      {socket.toasts.length > 0 && (
        <div className="fixed top-16 inset-x-0 z-40 flex flex-col items-center gap-2 px-4 pointer-events-none">
          {socket.toasts.map((toast) => (
            <div
              key={toast.id}
              className={`pointer-events-auto px-4 py-2.5 rounded-2xl border-2 border-ink shadow-card-sm text-sm font-extrabold ${
                toast.type === 'success'
                  ? 'bg-mint text-ink'
                  : toast.type === 'warning'
                  ? 'bg-quizyellow text-ink'
                  : 'bg-white text-ink'
              }`}
            >
              {locale === 'ar' ? toast.messageAr : toast.messageEn}
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-6">
        {!socket.room && socket.discord.inDiscord ? (
          <div className="max-w-md mx-auto px-4 py-16">
            <div className="bw-purple-card px-6 pb-8 pt-12 text-center space-y-4">
              <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">
                {socket.discord.error ? '!' : socket.discordLeftRoom ? '👋' : '🎮'}
              </div>
              {socket.discord.error ? (
                <>
                  <h2 className="text-xl font-black text-white">{t.discordErrorTitle}</h2>
                  <p className="text-xs font-mono bg-ink/30 rounded-xl p-3 text-quizyellow break-all" dir="ltr">
                    {socket.discord.error}
                  </p>
                </>
              ) : socket.discordLeftRoom ? (
                <>
                  <h2 className="text-2xl font-black text-white">{t.discordLeftTitle}</h2>
                  <p className="text-sm font-semibold text-white/90 leading-relaxed">
                    {t.discordLeftDesc}
                  </p>
                  <button
                    type="button"
                    onClick={socket.rejoinDiscordRoom}
                    disabled={!socket.connected || !socket.discord.session}
                    className="bw-btn-amber px-7 py-3 text-base"
                  >
                    <RotateCcw className="w-4 h-4" />
                    {t.discordRejoinBtn}
                  </button>
                </>
              ) : (
                <>
                  <h2 className="text-2xl font-black text-white">{t.discordConnectingTitle}</h2>
                  <p className="text-sm font-semibold text-white/90 leading-relaxed">
                    {t.discordConnectingDesc}
                  </p>
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-quizyellow text-ink border-2 border-ink text-xs font-black animate-pulse">
                    {socket.discord.session
                      ? `${socket.discord.session.user.globalName} ✓`
                      : 'Discord SDK...'}
                  </div>
                </>
              )}
            </div>
          </div>
        ) : !socket.room ? (
          <HomeScreen
            locale={locale}
            connected={socket.connected}
            onCreateRoom={socket.createRoom}
            onCreateSoloWithBots={socket.createSoloWithBots}
            onJoinRoom={socket.joinRoom}
            onOpenRules={() => setRulesOpen(true)}
          />
        ) : socket.room.phase === 'LOBBY' ? (
          <LobbyScreen
            room={socket.room}
            locale={locale}
            inDiscord={socket.discord.inDiscord}
            discordUserId={socket.discord.session?.user.id}
            discordParticipantsCount={socket.discord.participants.length}
            onOpenDiscordInvite={socket.openDiscordInvite}
            onUpdateSettings={socket.updateSettings}
            onUploadPack={socket.uploadCustomPack}
            onRemovePack={socket.removeCustomPack}
            onAddBot={socket.addBot}
            onKickPlayer={socket.kickPlayer}
            onTransferHost={socket.transferHost}
            onStartGame={socket.startGame}
            onLeaveRoom={socket.leaveRoom}
          />
        ) : (
          <GameBoard
            room={socket.room}
            locale={locale}
            inDiscord={socket.discord.inDiscord}
            reactions={socket.reactions}
            onSubmitClue={socket.submitClue}
            onToggleFlag={socket.toggleClueFlag}
            onMarkReviewReady={socket.markReviewReady}
            onSubmitGuess={socket.submitGuess}
            onPassGuess={socket.passGuess}
            onOverrideAccept={socket.overrideAcceptGuess}
            onNextRound={socket.nextRound}
            onVoteSkipWord={socket.voteSkipWord}
            onEndGame={socket.endGame}
            onKickPlayer={socket.kickPlayer}
            onTransferHost={socket.transferHost}
            onReturnToLobby={socket.returnToLobby}
            onLeaveRoom={socket.leaveRoom}
            onSendReaction={socket.sendReaction}
          />
        )}
      </main>

      {!socket.room && (
        <footer className="py-4 text-center text-xs font-bold text-muted flex items-center justify-center gap-3">
          <a href="/terms" target="_blank" rel="noreferrer" className="hover:text-quizpurple underline">
            {locale === 'ar' ? 'شروط الاستخدام' : 'Terms of Service'}
          </a>
          <span>•</span>
          <a href="/privacy" target="_blank" rel="noreferrer" className="hover:text-quizpurple underline">
            {locale === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
          </a>
        </footer>
      )}

      <RulesModal open={rulesOpen} locale={locale} onClose={() => setRulesOpen(false)} />
      <WordLookupModal locale={locale} inDiscord={socket.discord.inDiscord} />

      {/* Rejoin Previous Game Prompt (shown on page refresh when session is still active) */}
      {!socket.room && socket.pendingRejoin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 backdrop-blur-xs p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.rejoinTitle}
            className="bw-purple-card w-full max-w-md px-6 pb-6 pt-10 mt-6 space-y-4 text-center"
          >
            <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">
              <RotateCcw className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-black text-white">{t.rejoinTitle}</h2>
            <p className="text-sm font-semibold text-white/90 leading-relaxed">
              {t.rejoinDesc}{' '}
              <span
                className="inline-block font-display font-black px-2.5 py-0.5 rounded-lg bg-quizyellow text-ink border-2 border-ink mx-1"
                dir="ltr"
              >
                {socket.pendingRejoin.roomCode}
              </span>{' '}
              {t.rejoinAs} <span className="font-black text-quizyellow">{socket.pendingRejoin.playerName}</span>.
              <br />
              {t.rejoinAsk}
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                onClick={socket.confirmRejoin}
                className="bw-btn-mint flex-1 py-3 text-sm"
              >
                <RotateCcw className="w-4 h-4" />
                {t.rejoinYes}
              </button>
              <button
                type="button"
                onClick={socket.declineRejoin}
                className="bw-btn-ghost flex-1 py-3 text-sm"
              >
                <LogOut className="w-4 h-4" />
                {t.rejoinNo}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default App;
