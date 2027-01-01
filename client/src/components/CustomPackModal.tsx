import { useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, FileUp, Sparkles, X } from 'lucide-react';
import { Locale } from '@bashword/shared';
import { getT } from '../i18n';
import { openExternalUrl } from '../lib/discord';
import {
  AI_PROVIDERS,
  AiProviderLink,
  buildAiPackPrompt,
  exportPackAsTextFile,
  parseWordList,
  PersonalWordPack,
} from '../lib/personalPacks';

interface CustomPackModalProps {
  open: boolean;
  locale: Locale;
  inDiscord: boolean;
  initialPack?: PersonalWordPack | null;
  onClose: () => void;
  onSave: (params: {
    id?: string;
    name: string;
    lang: 'ar' | 'en';
    words: string[];
    addToRoom: boolean;
  }) => Promise<string | null>;
}

export function CustomPackModal({
  open,
  locale,
  inDiscord,
  initialPack,
  onClose,
  onSave,
}: CustomPackModalProps) {
  const t = getT(locale);
  const isAr = locale === 'ar';

  const [name, setName] = useState(initialPack?.name || '');
  const [lang, setLang] = useState<'ar' | 'en'>(initialPack?.lang || (locale === 'ar' ? 'ar' : 'en'));
  const [wordsText, setWordsText] = useState(initialPack ? initialPack.words.join('\n') : '');
  const [topic, setTopic] = useState('');
  const [wordCount, setWordCount] = useState(30);
  const [addToRoom, setAddToRoom] = useState(true);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportTxtFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim()) return;
      setWordsText((prev) => (prev.trim() ? `${prev.trim()}\n${text.trim()}` : text.trim()));
      if (!name.trim()) {
        const base = file.name.replace(/\.txt$/i, '').slice(0, 30);
        if (base) setName(base);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const aiPrompt = useMemo(
    () => buildAiPackPrompt({ lang, topic: topic.trim() || name.trim(), count: wordCount }),
    [lang, topic, name, wordCount]
  );

  const parsedWords = useMemo(() => parseWordList(wordsText), [wordsText]);

  if (!open) return null;

  const copyPromptToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(aiPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
      return true;
    } catch {
      return false;
    }
  };

  const handleOpenAiProvider = async (provider: AiProviderLink) => {
    await copyPromptToClipboard();
    const url = provider.buildUrl(aiPrompt);

    if (!inDiscord) {
      window.open(url, '_blank', 'noopener,noreferrer');
      if (!provider.supportsQueryParam) {
        setAiNotice(
          isAr
            ? `تم نسخ البرومبت تلقائياً! الصقه مباشرة في ${provider.name} 📋`
            : `Prompt copied automatically! Paste it right into ${provider.name} 📋`
        );
      } else {
        setAiNotice(null);
      }
      return;
    }

    const status = await openExternalUrl(url);
    if (status === 'blocked') {
      setAiNotice(
        isAr
          ? `تم نسخ البرومبت! افتح ${provider.shortUrl} في متصفحك والصقه مباشرة (ديسكورد يحظر الروابط الخارجية) 📋`
          : `Prompt copied! Open ${provider.shortUrl} in your browser & paste it (Discord blocks external links) 📋`
      );
    } else if (!provider.supportsQueryParam) {
      setAiNotice(
        isAr
          ? `تم نسخ البرومبت! الصقه مباشرة في ${provider.name} 📋`
          : `Prompt copied! Paste it directly in ${provider.name} 📋`
      );
    } else {
      setAiNotice(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (parsedWords.length < 3) {
      setFormError(t.errors.NEED_AT_LEAST_3_WORDS);
      return;
    }
    setSaving(true);
    const err = await onSave({
      id: initialPack?.id,
      name: name.trim() || (lang === 'ar' ? 'حزمتي' : 'My Pack'),
      lang,
      words: parsedWords,
      addToRoom,
    });
    setSaving(false);
    if (err) {
      setFormError(err);
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bw-card w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="bg-quizpurple text-white px-5 py-3.5 border-b-2 border-ink flex items-center justify-between gap-2">
          <h3 className="text-lg font-black flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-quizyellow" />
            {initialPack ? t.editPersonalPack : t.addCustomPack}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-xl bg-white text-ink border-2 border-ink hover:bg-quizyellow flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {formError && (
            <div className="p-3 rounded-2xl bg-bash text-white border-2 border-ink text-xs font-extrabold">
              {formError}
            </div>
          )}

          {/* Name + Language */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-7">
              <label className="block text-xs font-extrabold mb-1">{t.customPackName}</label>
              <input
                type="text"
                required
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isAr ? 'مثلاً: أفلام، أكلات، أنمي...' : 'e.g. Movies, Anime, Food...'}
                className="bw-input py-2.5 text-sm"
              />
            </div>

            <div className="sm:col-span-5 flex gap-1.5">
              {(['ar', 'en'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`flex-1 py-2.5 rounded-xl border-2 text-xs font-extrabold transition-all ${
                    lang === l
                      ? 'bg-quizpurple text-white border-ink shadow-card-sm'
                      : 'bg-[#F5F3FA] border-ink/30 text-ink'
                  }`}
                >
                  {l === 'ar' ? t.langAr : t.langEn}
                </button>
              ))}
            </div>
          </div>

          {/* AI Prompt Generator & Quick Launch Box */}
          <div className="p-4 rounded-2xl bg-[#F5F3FA] border-2 border-ink space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-black text-quizpurple flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                {t.aiPromptTitle}
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold text-muted">{t.aiWordCount}:</span>
                {[20, 30, 50, 80].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setWordCount(c)}
                    className={`px-2 py-0.5 rounded-lg border text-[11px] font-black ${
                      wordCount === c
                        ? 'bg-quizyellow text-ink border-ink'
                        : 'bg-white text-muted border-ink/30'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder={t.aiTopicPlaceholder}
              className="bw-input py-2 text-xs"
            />

            {/* Generated Prompt Preview + Copy Button */}
            <div className="relative">
              <pre
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="p-3 rounded-xl bg-white border-2 border-ink/30 text-[11px] font-sans font-semibold text-ink whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto"
              >
                {aiPrompt}
              </pre>
              <button
                type="button"
                onClick={copyPromptToClipboard}
                className="mt-2 bw-btn-amber py-1.5 px-3 text-xs w-full sm:w-auto"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPrompt ? t.copied : t.copyAiPrompt}
              </button>
            </div>

            {/* AI Sites Quick Launch Buttons */}
            <div className="space-y-1.5 pt-1 border-t border-ink/15">
              <div className="text-[11px] font-extrabold text-muted">{t.openInAiLabel}</div>
              <div className="flex flex-wrap gap-1.5">
                {AI_PROVIDERS.map((provider) => (
                  <button
                    key={provider.id}
                    type="button"
                    onClick={() => handleOpenAiProvider(provider)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 border-ink shadow-card-sm hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none transition-all text-xs font-black ${provider.badgeColor}`}
                  >
                    <span>{provider.name}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                ))}
              </div>
              {aiNotice && (
                <div className="p-2 rounded-xl bg-quizyellow/45 border border-ink text-[11px] font-extrabold text-ink">
                  {aiNotice}
                </div>
              )}
            </div>
          </div>

          {/* Words Textarea */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
              <label className="text-xs font-extrabold">{t.customPackWords}</label>
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,text/plain"
                  onChange={handleImportTxtFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-ink/40 text-[11px] font-extrabold text-ink hover:bg-quizyellow"
                >
                  <FileUp className="w-3 h-3" />
                  {t.importTxtBtn}
                </button>
                {parsedWords.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      exportPackAsTextFile({
                        name: name.trim() || 'bashword-pack',
                        words: parsedWords,
                      })
                    }
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-ink/40 text-[11px] font-extrabold text-ink hover:bg-mint/40"
                  >
                    <Download className="w-3 h-3" />
                    {t.exportPersonalPack}
                  </button>
                )}
                <span
                  className={`text-[11px] font-black px-2 py-0.5 rounded-full border border-ink ${
                    parsedWords.length >= 3 ? 'bg-mint text-ink' : 'bg-white text-muted'
                  }`}
                >
                  {parsedWords.length} {t.wordsReadyCount}
                </span>
              </div>
            </div>
            <textarea
              rows={5}
              required
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              value={wordsText}
              onChange={(e) => setWordsText(e.target.value)}
              placeholder={
                lang === 'ar'
                  ? 'الصق الكلمات هنا (كلمة في كل سطر):\nقهوة\nشاطئ\nصاروخ'
                  : 'Paste words here (one per line):\nCoffee\nBeach\nRocket'
              }
              className="bw-input text-sm"
            />
          </div>

          {/* Add to current room toggle */}
          <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#F5F3FA] border-2 border-ink/30 cursor-pointer">
            <span className="text-xs font-extrabold text-ink">{t.addPackToRoomToggle}</span>
            <input
              type="checkbox"
              checked={addToRoom}
              onChange={(e) => setAddToRoom(e.target.checked)}
              className="w-4 h-4 accent-quizpurple"
            />
          </label>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#F5F3FA] border-t-2 border-ink flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="bw-btn-ghost py-2 px-4 text-sm">
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={saving || parsedWords.length < 3}
            className="bw-btn-mint py-2 px-5 text-sm"
          >
            {t.savePack}
          </button>
        </div>
      </form>
    </div>
  );
}
