import { useEffect, useState } from 'react';
import { BookOpen, Check, Copy, ExternalLink, Loader2, Search, X } from 'lucide-react';
import { Locale, WordLookupResult } from '@bashword/shared';
import { getApiBasePrefix, openExternalUrl } from '../lib/discord';
import { WORD_LOOKUP_EVENT } from './SearchWordButton';

interface WordLookupModalProps {
  locale: Locale;
  inDiscord: boolean;
}

export function WordLookupModal({ locale, inDiscord }: WordLookupModalProps) {
  const [word, setWord] = useState<string | null>(null);
  const [context, setContext] = useState<string | undefined>(undefined);
  const [useContextSearch, setUseContextSearch] = useState(false);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<WordLookupResult | null>(null);
  const [error, setError] = useState(false);
  const [copiedWord, setCopiedWord] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ word?: string; context?: string; preferContext?: boolean }>).detail;
      if (detail?.word) {
        setWord(detail.word);
        setContext(detail.context);
        setUseContextSearch(Boolean(detail.preferContext && detail.context));
      }
    };
    window.addEventListener(WORD_LOOKUP_EVENT, handler);
    return () => window.removeEventListener(WORD_LOOKUP_EVENT, handler);
  }, []);

  useEffect(() => {
    if (!word) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWord(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [word]);

  useEffect(() => {
    if (!word) return;
    let cancelled = false;
    setLoading(true);
    setData(null);
    setError(false);
    setCopiedWord(false);
    setLinkFeedback(null);
    setImgFailed(false);

    const prefix = getApiBasePrefix();
    const ctxParam = context ? `&ctx=${encodeURIComponent(context)}` : '';
    const strictParam = useContextSearch ? '&strict=1' : '';
    fetch(`${prefix}/api/lookup?q=${encodeURIComponent(word)}${ctxParam}${strictParam}`)
      .then((res) => (res.ok ? (res.json() as Promise<WordLookupResult>) : Promise.reject()))
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [word, context, useContextSearch]);

  if (!word) return null;

  const isAr = locale === 'ar';
  const fullQuery = context && useContextSearch ? `${word} ${context}` : word;
  const googleUrl = data?.googleUrl || `https://www.google.com/search?q=${encodeURIComponent(fullQuery)}`;
  const prefix = getApiBasePrefix();
  const proxiedImg =
    data?.imageUrl && !imgFailed
      ? `${prefix}/api/lookup-image?url=${encodeURIComponent(data.imageUrl)}`
      : null;

  const hasContent = Boolean(
    data &&
      (data.summary ||
        data.description ||
        data.definitions.length > 0 ||
        data.translation?.summary ||
        data.translation?.title)
  );

  const handleCopyWord = async () => {
    try {
      await navigator.clipboard.writeText(word);
      setCopiedWord(true);
      setTimeout(() => setCopiedWord(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenGoogleInDiscord = async () => {
    const status = await openExternalUrl(googleUrl);
    if (status === 'blocked') {
      try {
        await navigator.clipboard.writeText(googleUrl);
        setLinkFeedback(
          isAr
            ? 'ديسكورد يمنع فتح الروابط الخارجية — تم نسخ رابط قوقل للحافظة 📋'
            : 'Discord blocked external popup — Google link copied to clipboard 📋'
        );
      } catch {
        setLinkFeedback(googleUrl);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4"
      onClick={() => setWord(null)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={word}
        className="bw-card w-full max-w-lg overflow-hidden max-h-[85vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Quiz-Pop Purple Header */}
        <div className="bg-quizpurple text-white px-5 py-4 border-b-2 border-ink flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-quizyellow text-ink border-2 border-ink flex items-center justify-center shrink-0">
              <Search className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl font-black truncate">{data?.title || word}</h3>
                {context && (
                  <span className="px-2 py-0.5 rounded-full bg-white/20 text-white border border-white/40 text-[11px] font-extrabold">
                    {context}
                  </span>
                )}
                {data?.translation?.title && (
                  <span className="px-2.5 py-0.5 rounded-full bg-quizyellow text-ink border-2 border-ink text-xs font-black">
                    {data.translation.title}
                  </span>
                )}
              </div>
              {(data?.phonetic || data?.description) && (
                <p className="text-xs font-bold text-white/85 truncate">
                  {data.phonetic ? `${data.phonetic} • ` : ''}
                  {data.description || ''}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setWord(null)}
            aria-label="Close"
            className="w-8 h-8 rounded-xl bg-white text-ink border-2 border-ink hover:bg-quizyellow flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Optional 1-click toggle between exact word vs word + pack/category */}
        {context && (
          <div className="px-5 py-2 bg-[#F5F3FA] border-b border-ink/20 flex items-center gap-1.5 flex-wrap text-[11px] font-extrabold">
            <button
              type="button"
              onClick={() => setUseContextSearch(false)}
              className={`px-2.5 py-1 rounded-full border transition-all ${
                !useContextSearch
                  ? 'bg-quizpurple text-white border-ink'
                  : 'bg-white text-ink border-ink/30 hover:border-ink'
              }`}
            >
              {word}
            </button>
            <button
              type="button"
              onClick={() => setUseContextSearch(true)}
              className={`px-2.5 py-1 rounded-full border transition-all ${
                useContextSearch
                  ? 'bg-quizpurple text-white border-ink'
                  : 'bg-white text-ink border-ink/30 hover:border-ink'
              }`}
            >
              {word} + {context}
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-10 flex flex-col items-center justify-center gap-2.5 text-muted">
              <Loader2 className="w-7 h-7 animate-spin text-quizpurple" />
              <span className="text-sm font-extrabold">
                {isAr ? `جارٍ البحث عن "${word}"...` : `Looking up "${word}"...`}
              </span>
            </div>
          ) : error || !hasContent ? (
            <div className="py-6 text-center space-y-2">
              <div className="text-3xl">🔍</div>
              <p className="text-sm font-extrabold text-ink">
                {isAr
                  ? `لم نجد تعريفاً مباشراً لـ "${word}" في القاموس.`
                  : `No quick encyclopedia entry found for "${word}".`}
              </p>
              <p className="text-xs font-semibold text-muted">
                {isAr
                  ? 'يمكنك نسخ الكلمة أو فتح البحث في قوقل من الأزرار بالأسفل.'
                  : 'You can copy the word or open Google Search below.'}
              </p>
            </div>
          ) : (
            <>
              {/* Summary + Optional Thumbnail */}
              {(data?.summary || proxiedImg) && (
                <div className="flex flex-col sm:flex-row gap-3.5 items-start">
                  {proxiedImg && (
                    <img
                      src={proxiedImg}
                      alt={data?.title || word}
                      onError={() => setImgFailed(true)}
                      className="w-24 h-24 sm:w-28 sm:h-28 object-cover rounded-2xl border-2 border-ink shadow-card-sm shrink-0 bg-[#F5F3FA]"
                    />
                  )}
                  {data?.summary && (
                    <p
                      dir={data.detectedLang === 'ar' ? 'rtl' : 'ltr'}
                      className="text-sm font-semibold text-ink leading-relaxed"
                    >
                      {data.summary}
                    </p>
                  )}
                </div>
              )}

              {/* Cross-language counterpart summary (great for bilingual players!) */}
              {data?.translation?.summary && (
                <div
                  dir={data.translation.lang === 'ar' ? 'rtl' : 'ltr'}
                  className="p-3.5 rounded-2xl bg-[#F5F3FA] border-2 border-ink/25 space-y-1"
                >
                  <div className="text-xs font-black text-quizpurple">
                    {data.translation.lang === 'ar' ? 'بالعربية:' : 'In English:'}{' '}
                    {data.translation.title}
                    {data.translation.description ? ` — ${data.translation.description}` : ''}
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-ink/90 leading-relaxed">
                    {data.translation.summary}
                  </p>
                </div>
              )}

              {/* Dictionary Definitions */}
              {data && data.definitions.length > 0 && (
                <div className="space-y-2" dir="ltr">
                  <div className="text-xs font-black uppercase tracking-wide text-muted flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-quizpurple" />
                    {isAr ? 'التعريف اللغوي' : 'Dictionary'}
                  </div>
                  <div className="space-y-2">
                    {data.definitions.map((d, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-quizyellow/25 border-2 border-ink/20 text-xs sm:text-sm space-y-1"
                      >
                        {d.partOfSpeech && (
                          <span className="inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-quizpurple text-white me-2">
                            {d.partOfSpeech}
                          </span>
                        )}
                        <span className="font-bold text-ink">{d.definition}</span>
                        {d.example && (
                          <p className="text-xs italic text-muted">“{d.example}”</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {linkFeedback && (
            <div className="p-2.5 rounded-xl bg-quizyellow/45 border-2 border-ink text-xs font-extrabold text-ink text-center break-all">
              {linkFeedback}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#F5F3FA] border-t-2 border-ink flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleCopyWord}
            className="bw-btn-ghost py-2 px-3.5 text-xs"
          >
            {copiedWord ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedWord
              ? isAr
                ? 'تم النسخ!'
                : 'Copied!'
              : isAr
              ? 'نسخ الكلمة'
              : 'Copy Word'}
          </button>

          {inDiscord ? (
            <button
              type="button"
              onClick={handleOpenGoogleInDiscord}
              className="bw-btn-amber py-2 px-4 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {isAr ? 'فتح في قوقل' : 'Open in Google'}
            </button>
          ) : (
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bw-btn-amber py-2 px-4 text-xs"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {isAr ? 'فتح في قوقل' : 'Open in Google'}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
