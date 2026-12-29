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
      {/* Hero Banner */}
      <div className="text-center mb-8 sm:mb-10">
        <div className="inline-flex items-center justify-center gap-2 mb-4" dir="ltr">
          <motion.span
            initial={{ x: -24, rotate: -6 }}
            animate={{ x: 0, rotate: -3 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            className="px-4 py-2 rounded-2xl bg-bash text-white border-2 border-ink shadow-card font-display text-3xl sm:text-5xl font-black tracking-tight"
          >
            BASH
          </motion.span>
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: [0, 1.35, 1] }}
            transition={{ delay: 0.15, duration: 0.35 }}
            className="text-2xl sm:text-3xl"
          >
            💥
          </motion.span>
          <motion.span
            initial={{ x: 24, rotate: 6 }}
            animate={{ x: 0, rotate: 2 }}
            transition={{ type: 'spring', stiffness: 260, damping: 16 }}
            className="px-4 py-2 rounded-2xl bg-amberpop text-ink border-2 border-ink shadow-card font-display text-3xl sm:text-5xl font-black tracking-tight"
          >
            WORD
          </motion.span>
        </div>

        <p className="text-lg sm:text-xl font-extrabold text-ink mb-2">{t.tagline}</p>
        <p className="text-sm sm:text-base text-stone-600 font-semibold max-w-xl mx-auto leading-relaxed">
          {t.heroDesc}
        </p>

        {/* Mini Interactive Example Strip */}
        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 bg-white border-2 border-ink rounded-2xl px-4 py-2.5 shadow-card-sm text-xs sm:text-sm font-extrabold">
          <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-ink">
            {locale === 'ar' ? 'الكلمة: بطريق' : 'Word: PENGUIN'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-red-100 border border-bash text-red-800 line-through">
            {locale === 'ar' ? 'ثلج 💥' : 'ICE 💥'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-red-100 border border-bash text-red-800 line-through">
            {locale === 'ar' ? 'الثلج 💥' : 'ICE 💥'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-mint text-emerald-900">
            {locale === 'ar' ? 'بدلة ✅' : 'TUXEDO ✅'}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-100 border border-mint text-emerald-900">
            {locale === 'ar' ? 'طائر ✅' : 'FLIGHTLESS ✅'}
          </span>
        </div>
      </div>

      {/* Main Entry Card */}
      <div className="bw-card p-6 sm:p-8 max-w-xl mx-auto">
        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border-2 border-bash text-red-900 text-sm font-bold flex items-center gap-2">
            <Zap className="w-4 h-4 shrink-0 text-bash" />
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
                    ? 'border-ink bg-amberpop shadow-card-sm scale-105'
                    : 'border-stone-300 bg-paper hover:border-ink'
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
            <div className="border-t-2 border-dashed border-stone-300 w-full" />
            <span className="bg-white px-3 text-xs font-extrabold text-stone-500 uppercase">
              {locale === 'ar' ? 'أو' : 'OR'}
            </span>
            <div className="border-t-2 border-dashed border-stone-300 w-full" />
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

        <div className="mt-6 pt-4 border-t-2 border-stone-100 flex items-center justify-between text-xs font-bold text-stone-500">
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
