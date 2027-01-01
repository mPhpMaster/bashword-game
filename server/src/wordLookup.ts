import { WordLookupDefinition, WordLookupResult } from '@bashword/shared';

const USER_AGENT = 'BashwordGame/1.2 (https://bashword-game.vercel.app)';
const FETCH_TIMEOUT_MS = 4500;
const CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;

interface CacheEntry {
  expiresAt: number;
  data: WordLookupResult;
}

const lookupCache = new Map<string, CacheEntry>();

function isArabicText(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface WikiSummaryResponse {
  type?: string;
  title?: string;
  description?: string;
  extract?: string;
  thumbnail?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

async function fetchWikiSummaryByTitle(
  lang: 'ar' | 'en',
  title: string
): Promise<WikiSummaryResponse | null> {
  const encoded = encodeURIComponent(title.trim().replace(/\s+/g, '_'));
  const res = await fetchJson<WikiSummaryResponse>(
    `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encoded}`
  );
  if (
    res &&
    res.extract &&
    res.type !== 'https://mediawiki.org/wiki/HyperSwitch/errors/not_found'
  ) {
    return res;
  }
  return null;
}

async function searchWikiContextual(
  lang: 'ar' | 'en',
  query: string,
  context?: string,
  preferContext = false
): Promise<WikiSummaryResponse | null> {
  interface WikiSearchRes {
    query?: { search?: Array<{ title?: string }> };
  }
  const cleanCtx = (context || '').trim();

  // For built-in words (preferContext = false), try the exact standalone article FIRST (e.g. "خنجر" -> خنجر, not "خنجر سعودي")
  if (!preferContext) {
    const direct = await fetchWikiSummaryByTitle(lang, query);
    if (direct && direct.type !== 'disambiguation') {
      return direct;
    }
  }

  if (cleanCtx) {
    const combined = `${query} ${cleanCtx}`;
    const searchRes = await fetchJson<WikiSearchRes>(
      `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(combined)}&srlimit=3&format=json`
    );
    const hits = searchRes?.query?.search?.map((s) => s.title).filter(Boolean) as
      | string[]
      | undefined;

    if (hits && hits.length > 0) {
      const qLower = query.toLowerCase();
      const titleMatch = hits.find((t) => t.toLowerCase().includes(qLower));
      if (titleMatch) {
        const summary = await fetchWikiSummaryByTitle(lang, titleMatch);
        if (summary && summary.type !== 'disambiguation') return summary;
      }

      const direct = await fetchWikiSummaryByTitle(lang, query);
      if (direct && direct.type !== 'disambiguation') {
        return direct;
      }
      const firstContextual = await fetchWikiSummaryByTitle(lang, hits[0]);
      if (firstContextual) return firstContextual;
    }
  }

  return fetchWikiSummary(lang, query);
}

async function fetchWikiSummary(
  lang: 'ar' | 'en',
  title: string
): Promise<WikiSummaryResponse | null> {
  const direct = await fetchWikiSummaryByTitle(lang, title);
  if (direct) return direct;

  // Fallback to Wikipedia opensearch for plurals, alternate spelling, or casing
  const searchRes = await fetchJson<[string, string[]]>(
    `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(title.trim())}&limit=1&namespace=0&format=json`
  );
  const firstHit = Array.isArray(searchRes?.[1]) ? searchRes[1][0] : undefined;
  if (!firstHit) return null;

  return fetchWikiSummaryByTitle(lang, firstHit);
}

async function fetchWikiLangLink(
  fromLang: 'ar' | 'en',
  toLang: 'ar' | 'en',
  wikiTitle: string
): Promise<string | null> {
  interface LangLinkRes {
    query?: {
      pages?: Record<string, { langlinks?: Array<{ lang?: string; '*'?: string }> }>;
    };
  }
  const url = `https://${fromLang}.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(wikiTitle)}&prop=langlinks&lllang=${toLang}&redirects=1&format=json`;
  const data = await fetchJson<LangLinkRes>(url);
  const pages = data?.query?.pages;
  if (!pages) return null;
  for (const page of Object.values(pages)) {
    const link = page.langlinks?.find((l) => l.lang === toLang)?.['*'];
    if (link) return link;
  }
  return null;
}

interface DictEntry {
  phonetic?: string;
  phonetics?: Array<{ text?: string }>;
  meanings?: Array<{
    partOfSpeech?: string;
    definitions?: Array<{ definition?: string; example?: string }>;
  }>;
}

async function fetchEnglishDictionary(word: string): Promise<{
  phonetic?: string;
  definitions: WordLookupDefinition[];
}> {
  const cleaned = word.trim().toLowerCase();
  if (!/^[a-z][a-z\s'-]{0,40}$/.test(cleaned)) {
    return { definitions: [] };
  }
  const entries = await fetchJson<DictEntry[]>(
    `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleaned)}`
  );
  if (!Array.isArray(entries) || entries.length === 0) {
    return { definitions: [] };
  }

  const first = entries[0];
  const phonetic =
    first.phonetic || first.phonetics?.find((p) => p.text)?.text || undefined;
  const definitions: WordLookupDefinition[] = [];

  for (const meaning of first.meanings || []) {
    for (const def of meaning.definitions || []) {
      if (def.definition && definitions.length < 3) {
        definitions.push({
          partOfSpeech: meaning.partOfSpeech,
          definition: def.definition,
          example: def.example,
        });
      }
    }
    if (definitions.length >= 3) break;
  }

  return { phonetic, definitions };
}

export function isAllowedWikimediaImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'upload.wikimedia.org' ||
      parsed.hostname === 'thumb.wikimedia.org'
    );
  } catch {
    return false;
  }
}

export async function lookupWord(
  rawQuery: string,
  rawContext?: string,
  preferContext = false
): Promise<WordLookupResult> {
  const query = rawQuery.trim().slice(0, 64);
  const context = (rawContext || '').trim().slice(0, 48) || undefined;
  const cacheKey = `${query.toLowerCase()}|${(context || '').toLowerCase()}|${preferContext ? '1' : '0'}`;
  const cached = lookupCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const detectedLang: 'ar' | 'en' = isArabicText(query) ? 'ar' : 'en';
  const otherLang: 'ar' | 'en' = detectedLang === 'ar' ? 'en' : 'ar';
  const googleQuery = context && preferContext ? `${query} ${context}` : query;
  const googleUrl = `https://www.google.com/search?q=${encodeURIComponent(googleQuery)}`;

  const [wiki, dict] = await Promise.all([
    searchWikiContextual(detectedLang, query, context, preferContext),
    detectedLang === 'en' ? fetchEnglishDictionary(query) : Promise.resolve({ phonetic: undefined, definitions: [] }),
  ]);

  let translation: WordLookupResult['translation'];
  if (wiki?.title) {
    const translatedTitle = await fetchWikiLangLink(detectedLang, otherLang, wiki.title);
    if (translatedTitle) {
      const otherWiki = await fetchWikiSummary(otherLang, translatedTitle);
      translation = {
        lang: otherLang,
        title: otherWiki?.title || translatedTitle,
        description: otherWiki?.description,
        summary: otherWiki?.extract?.slice(0, 260),
      };
    }
  }

  const thumb = wiki?.thumbnail?.source;
  const imageUrl = thumb && isAllowedWikimediaImageUrl(thumb) ? thumb : undefined;

  const result: WordLookupResult = {
    query,
    context,
    detectedLang,
    title: wiki?.title || query,
    phonetic: dict.phonetic,
    description: wiki?.description,
    summary: wiki?.extract?.slice(0, 420),
    translation,
    definitions: dict.definitions,
    imageUrl,
    wikiUrl: wiki?.content_urls?.desktop?.page,
    googleUrl,
  };

  if (lookupCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = lookupCache.keys().next().value;
    if (oldestKey) lookupCache.delete(oldestKey);
  }
  lookupCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: result });
  return result;
}
