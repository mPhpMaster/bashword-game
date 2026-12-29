import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Bot, Plus, Users, Sparkles, Zap } from 'lucide-react';
import { AVATAR_EMOJIS, Locale, PackLanguage } from '@bashword/shared';
import { getT } from '../i18n';

interface HomeScreenProps {
  locale: Locale;
  connected: boolean;
  onCreateRoom: (name: string, lang: PackLanguage, emoji: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onCreateSoloWithBots: (name: string, lang: PackLanguage, emoji: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onJoinRoom: (code: string, name: string, emoji: string) => Promise<{ ok: boolean; errorCode?: string }>;
  onOpenRules: () => void;
}

export function HomeScreen({
  locale,
  connected,
  onCreateRoom,
  onCreateSoloWithBots,
  onJoinRoom,
  onOpenRules,
}: HomeScreenProps) {
  const t = getT(locale);
  const [name, setName] = useState(() => localStorage.getItem('bashword_name') || '');
  const [avatar, setAvatar] = useState(
    () => localStorage.getItem('bashword_avatar') || AVATAR_EMOJIS[0]
  );
  const [roomCode, setRoomCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      setRoomCode(code.toUpperCase().slice(0, 6));
    }
  }, []);

  const persistProfile = (n: string, av: string) => {
    try {
      localStorage.setItem('bashword_name', n);
      localStorage.setItem('bashword_avatar', av);
    } catch {
      // ignore
    }
  };

  const translateErr = (code?: string) => {
    if (!code) return null;
    return (t.errors as Record<string, string>)[code] || code;
  };

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.errors.NAME_REQUIRED);
      return;
    }
    setError(null);
    setBusy(true);
    persistProfile(trimmed, avatar);
    const res = await onCreateRoom(trimmed, locale === 'ar' ? 'ar' : 'en', avatar);
    setBusy(false);
    if (!res.ok) setError(translateErr(res.errorCode));
  };

  const handleCreateSolo = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.errors.NAME_REQUIRED);
      return;
    }
    setError(null);
    setBusy(true);
    persistProfile(trimmed, avatar);
    const res = await onCreateSoloWithBots(trimmed, locale === 'ar' ? 'ar' : 'en', avatar);
    setBusy(false);
    if (!res.ok) setError(translateErr(res.errorCode));
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t.errors.NAME_REQUIRED);
      return;
    }
    if (!roomCode.trim()) {
      setError(t.errors.ROOM_NOT_FOUND);
      return;
    }
    setError(null);
    setBusy(true);
    persistProfile(trimmed, avatar);
    const res = await onJoinRoom(roomCode.trim().toUpperCase(), trimmed, avatar);
    setBusy(false);
    if (!res.ok) setError(translateErr(res.errorCode));
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12">
      {/* Hero Banner — Quiz Time Inspired 3D Block Title + Purple Card with Floating Yellow '?' Badge */}
      <div className="text-center mb-7">
        <motion.h1
          initial={{ y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
          dir="ltr"
          className="font-display font-black text-5xl sm:text-7xl tracking-wider bw-3d-title select-none mb-9"
        >
          BASH WORD
        </motion.h1>

        {/* Signature Purple Hero Card with Floating Yellow Circle '?' Badge */}
        <div className="bw-purple-card max-w-xl mx-auto px-5 pb-5 pt-10">
          <div className="bw-circle-badge absolute -top-7 left-1/2 -translate-x-1/2">?</div>
          <p className="text-lg sm:text-xl font-black text-white mb-1.5">{t.tagline}</p>
          <p className="text-xs sm:text-sm text-white/90 font-semibold leading-relaxed">
            {t.heroDesc}
          </p>

          {/* Mini Interactive Example Strip */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-black">
            <span className="px-3 py-1 rounded-full bg-white text-ink border-2 border-ink">
              {locale === 'ar' ? 'الكلمة: بطريق' : 'Word: PENGUIN'}
            </span>
            <span className="px-3 py-1 rounded-full bg-bash text-white border-2 border-ink line-through">
              {locale === 'ar' ? 'ثلج 💥' : 'ICE 💥'}
            </span>
            <span className="px-3 py-1 rounded-full bg-bash text-white border-2 border-ink line-through">
              {locale === 'ar' ? 'الثلج 💥' : 'ICE 💥'}
            </span>
            <span className="px-3 py-1 rounded-full bg-quizyellow text-ink border-2 border-ink">
              {locale === 'ar' ? 'بدلة ✅' : 'TUXEDO ✅'}
            </span>
            <span className="px-3 py-1 rounded-full bg-quizyellow text-ink border-2 border-ink">
              {locale === 'ar' ? 'طائر ✅' : 'FLIGHTLESS ✅'}
            </span>
          </div>
        </div>
      </div>

      {/* Main Entry Card */}
      <div className="bw-card p-6 sm:p-7 max-w-xl mx-auto">
        {error && (
          <div className="mb-4 p-3 rounded-2xl bg-bash text-white border-2 border-ink text-sm font-extrabold flex items-center gap-2">
            <Zap className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Nickname */}
        <div className="mb-5">
          <label className="block text-sm font-extrabold mb-1.5">{t.yourName}</label>
          <input
            type="text"
            maxLength={20}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t.namePlaceholder}
            className="bw-input"
          />
        </div>

        {/* Avatar Picker */}
        <div className="mb-6">
          <label className="block text-sm font-extrabold mb-2">{t.chooseAvatar}</label>
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
            {AVATAR_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setAvatar(em)}
                className={`h-10 rounded-xl border-2 text-lg flex items-center justify-center transition-all ${
                  avatar === em
                    ? 'border-ink bg-quizyellow shadow-card-sm scale-105'
                    : 'border-ink/25 bg-[#F5F3FA] hover:border-ink'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        {/* Create vs Solo vs Join */}
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!connected || busy}
              onClick={handleCreate}
              className="bw-btn-primary w-full py-3.5 text-base"
            >
              <Plus className="w-5 h-5" />
              {t.createRoom}
            </button>

            <button
              type="button"
              disabled={!connected || busy}
              onClick={handleCreateSolo}
              className="bw-btn-mint w-full py-3.5 text-base"
            >
              <Bot className="w-5 h-5" />
              {t.playWithBots}
            </button>
          </div>

          <div className="relative flex items-center justify-center my-2">
            <div className="border-t-2 border-dashed border-ink/20 w-full" />
            <span className="bg-white px-3 text-xs font-black text-muted uppercase">
              {locale === 'ar' ? 'أو' : 'OR'}
            </span>
            <div className="border-t-2 border-dashed border-ink/20 w-full" />
          </div>

          <form onSubmit={handleJoin} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={6}
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
              placeholder={t.roomCodePlaceholder}
              dir="ltr"
              className="bw-input font-display text-center tracking-widest uppercase sm:w-44"
            />
            <button
              type="submit"
              disabled={!connected || busy}
              className="bw-btn-amber flex-1 py-3 text-base"
            >
              <Users className="w-5 h-5" />
              {t.joinRoom}
              <ArrowRight className={`w-4 h-4 ${locale === 'ar' ? 'rotate-180' : ''}`} />
            </button>
          </form>
        </div>

        <div className="mt-6 pt-4 border-t-2 border-ink/10 flex items-center justify-between text-xs font-bold text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2.5 h-2.5 rounded-full border border-ink ${
                connected ? 'bg-mint' : 'bg-bash animate-pulse'
              }`}
            />
            {connected
              ? locale === 'ar'
                ? 'متصل بالخادم'
                : 'Connected'
              : locale === 'ar'
              ? 'جارٍ الاتصال...'
              : 'Connecting...'}
          </span>

          <button
            type="button"
            onClick={onOpenRules}
            className="inline-flex items-center gap-1 text-cobalt hover:underline font-extrabold"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {t.howToPlay}
          </button>
        </div>
      </div>
    </div>
  );
}
