const ARABIC_DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const ARABIC_TATWEEL_REGEX = /\u0640/g;
const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;
const LATIN_CHAR_REGEX = /[A-Za-z]/;

/**
 * Common Arabic words (normalized) where leading "ال" is part of the root/word
 * rather than the definite article.
 */
const ARABIC_AL_EXCEPTIONS = new Set([
  'الله',
  'الوان',
  'العاب',
  'المانيا',
  'الماس',
  'البوم',
  'الهام',
  'التزام',
  'التهاب',
  'التقاء',
  'الفة',
  'الفه',
  'القاب',
  'القاء',
  'الغاز',
  'الواح',
  'الام',
  'الوف',
  'الفين',
]);

export function detectScript(text: string): 'ar' | 'en' | 'mixed' | 'other' {
  const hasAr = ARABIC_CHAR_REGEX.test(text);
  const hasEn = LATIN_CHAR_REGEX.test(text);
  if (hasAr && hasEn) return 'mixed';
  if (hasAr) return 'ar';
  if (hasEn) return 'en';
  return 'other';
}

export function normalizeArabic(input: string): string {
  let s = input
    .normalize('NFKC')
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(ARABIC_TATWEEL_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064A0-9]/g, '');

  if (s.startsWith('ال') && s.length >= 5 && !ARABIC_AL_EXCEPTIONS.has(s)) {
    s = s.slice(2);
  }
  return s;
}

export function stemEnglishSimple(word: string): string {
  if (word.length <= 3) return word;
  // Possessive 's already stripped before calling or ends with s
  if (word.endsWith('ies') && word.length > 4) {
    return word.slice(0, -3) + 'y';
  }
  if (
    word.length > 4 &&
    (word.endsWith('ches') ||
      word.endsWith('shes') ||
      word.endsWith('xes') ||
      word.endsWith('zes') ||
      word.endsWith('ses'))
  ) {
    return word.slice(0, -2);
  }
  if (
    word.endsWith('s') &&
    !word.endsWith('ss') &&
    !word.endsWith('us') &&
    !word.endsWith('is') &&
    !word.endsWith('os')
  ) {
    return word.slice(0, -1);
  }
  return word;
}

export function normalizeEnglish(input: string): string {
  const cleaned = input
    .normalize('NFKC')
    .toLowerCase()
    .replace(/'s\b/g, '')
    .replace(/[^a-z0-9]/g, '');
  return stemEnglishSimple(cleaned);
}

/**
 * Produces a canonical comparison key for crash/bash detection and guess matching.
 */
export function normalizeForComparison(input: string): string {
  const trimmed = input.normalize('NFKC').trim();
  if (!trimmed) return '';
  const script = detectScript(trimmed);
  if (script === 'ar') {
    return normalizeArabic(trimmed);
  }
  if (script === 'en') {
    return normalizeEnglish(trimmed);
  }
  // Mixed or digits-only: normalize both scripts gracefully
  return trimmed
    .toLowerCase()
    .replace(ARABIC_DIACRITICS_REGEX, '')
    .replace(ARABIC_TATWEEL_REGEX, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0621-\u064Aa-z0-9]/g, '');
}

/**
 * Classic Levenshtein edit distance (used for typo/similar-clue warnings and close-guess detection).
 */
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost
      );
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}
