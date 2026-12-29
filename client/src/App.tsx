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

export function App() {
  const [locale, setLocale] = useState<Locale>(() => {
    const saved = localStorage.getItem('bashword_locale');
    return saved === 'en' ? 'en' : 'ar';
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
      {/* Global Header */}
      <header className="sticky top-0 z-30 bg-[#FFF8F2]/85 backdrop-blur-md border-b border-orange-200/70">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2" dir="ltr">
            <span className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-coral to-peach text-white shadow-sm font-display font-black text-base tracking-tight">
              BASH
            </span>
            <span className="font-display font-black text-lg tracking-tight text-ink">WORD</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="bw-btn-ghost py-1.5 px-3 text-xs"
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">{t.howToPlay}</span>
            </button>

            <button
              type="button"
              onClick={toggleMute}
              className="bw-btn-ghost py-1.5 px-2.5 text-xs"
              aria-label="Toggle Sound"
            >
              {muted ? <VolumeX className="w-4 h-4 text-bash" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setLocale((l) => (l === 'ar' ? 'en' : 'ar'))}
              className="bw-btn-amber py-1.5 px-3 text-xs font-display"
            >
              <Globe className="w-4 h-4" />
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
              className={`pointer-events-auto px-4 py-2.5 rounded-2xl border shadow-card text-sm font-extrabold ${
                toast.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : toast.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-white border-orange-200 text-ink'
              }`}
            >
              {locale === 'ar' ? toast.messageAr : toast.messageEn}
            </div>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 pb-12">
        {!socket.room ? (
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
            onUpdateSettings={socket.updateSettings}
            onUploadPack={socket.uploadCustomPack}
            onAddBot={socket.addBot}
            onKickPlayer={socket.kickPlayer}
            onStartGame={socket.startGame}
            onLeaveRoom={socket.leaveRoom}
          />
        ) : (
          <GameBoard
            room={socket.room}
            locale={locale}
            reactions={socket.reactions}
            onSubmitClue={socket.submitClue}
            onToggleFlag={socket.toggleClueFlag}
            onMarkReviewReady={socket.markReviewReady}
            onSubmitGuess={socket.submitGuess}
            onPassGuess={socket.passGuess}
            onOverrideAccept={socket.overrideAcceptGuess}
            onNextRound={socket.nextRound}
            onEndGame={socket.endGame}
            onKickPlayer={socket.kickPlayer}
            onReturnToLobby={socket.returnToLobby}
            onLeaveRoom={socket.leaveRoom}
            onSendReaction={socket.sendReaction}
          />
        )}
      </main>

      <RulesModal open={rulesOpen} locale={locale} onClose={() => setRulesOpen(false)} />

      {/* Rejoin Previous Game Prompt (shown on page refresh when session is still active) */}
      {!socket.room && socket.pendingRejoin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-sm p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.rejoinTitle}
            className="bw-card w-full max-w-md p-6 space-y-4 text-center"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-coral to-peach text-white shadow-coral flex items-center justify-center">
              <RotateCcw className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-black">{t.rejoinTitle}</h2>
            <p className="text-sm font-semibold text-muted leading-relaxed">
              {t.rejoinDesc}{' '}
              <span
                className="inline-block font-display font-black px-2.5 py-0.5 rounded-lg bg-violet-100 text-violet-700 mx-1"
                dir="ltr"
              >
                {socket.pendingRejoin.roomCode}
              </span>{' '}
              {t.rejoinAs} <span className="font-black text-ink">{socket.pendingRejoin.playerName}</span>.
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
