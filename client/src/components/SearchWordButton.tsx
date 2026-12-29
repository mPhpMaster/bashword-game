import { Search } from 'lucide-react';
import { Locale } from '@bashword/shared';
import { openExternalUrl } from '../lib/discord';

interface SearchWordButtonProps {
  word: string;
  locale?: Locale;
  size?: 'xs' | 'sm' | 'md';
  tone?: 'on-purple' | 'on-light' | 'on-yellow';
}

export function SearchWordButton({
  word,
  locale = 'en',
  size = 'sm',
  tone = 'on-light',
}: SearchWordButtonProps) {
  const clean = word.trim();
  if (!clean) return null;

  const sizeClass =
    size === 'xs'
      ? 'w-6 h-6 rounded-full'
      : size === 'md'
      ? 'w-9 h-9 rounded-full'
      : 'w-7 h-7 rounded-full';

  const iconClass =
    size === 'xs' ? 'w-3 h-3' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  const toneClass =
    tone === 'on-purple'
      ? 'bg-quizyellow text-ink border-2 border-ink hover:bg-quizyellowhover shadow-card-sm'
      : tone === 'on-yellow'
      ? 'bg-white text-ink border-2 border-ink hover:bg-[#F5F3FA]'
      : 'bg-white text-ink border-2 border-ink hover:bg-quizyellow';

  const label =
    locale === 'ar' ? `ابحث في قوقل عن "${clean}"` : `Search Google for "${clean}"`;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const url = `https://www.google.com/search?q=${encodeURIComponent(clean)}`;
    void openExternalUrl(url);
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center shrink-0 transition-transform hover:scale-110 active:scale-95 ${sizeClass} ${toneClass}`}
    >
      <Search className={iconClass} />
    </button>
  );
}
