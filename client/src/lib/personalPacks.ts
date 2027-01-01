export interface PersonalWordPack {
  id: string;
  name: string;
  lang: 'ar' | 'en';
  words: string[];
  createdAt: number;
  updatedAt: number;
}

export interface AiProviderLink {
  id: string;
  name: string;
  badgeColor: string;
  supportsQueryParam: boolean;
  buildUrl: (prompt: string) => string;
  shortUrl: string;
}

export const AI_PROVIDERS: AiProviderLink[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    badgeColor: 'bg-emerald-500 text-white',
    supportsQueryParam: true,
    buildUrl: (prompt) => `https://chatgpt.com/?q=${encodeURIComponent(prompt)}`,
    shortUrl: 'chatgpt.com',
  },
  {
    id: 'claude',
    name: 'Claude',
    badgeColor: 'bg-amber-500 text-ink',
    supportsQueryParam: true,
    buildUrl: (prompt) => `https://claude.ai/new?q=${encodeURIComponent(prompt)}`,
    shortUrl: 'claude.ai',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    badgeColor: 'bg-blue-600 text-white',
    supportsQueryParam: false,
    buildUrl: () => 'https://gemini.google.com/app',
    shortUrl: 'gemini.google.com',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    badgeColor: 'bg-indigo-600 text-white',
    supportsQueryParam: false,
    buildUrl: () => 'https://chat.deepseek.com/',
    shortUrl: 'chat.deepseek.com',
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    badgeColor: 'bg-teal-600 text-white',
    supportsQueryParam: true,
    buildUrl: (prompt) => `https://www.perplexity.ai/search?q=${encodeURIComponent(prompt)}`,
    shortUrl: 'perplexity.ai',
  },
];

export function buildAiPackPrompt(params: {
  lang: 'ar' | 'en';
  topic?: string;
  count: number;
}): string {
  const cleanTopic = (params.topic || '').trim();
  const count = Math.min(100, Math.max(10, Math.floor(params.count || 30)));

  if (params.lang === 'ar') {
    const topicLine = cleanTopic ? ` حول موضوع: "${cleanTopic}"` : '';
    return [
      `أعطني ${count} كلمة عربية ممتعة ومناسبة للعبة التخمين والتلميحات الجماعية (مثل Bashword / Just One)${topicLine}.`,
      'الشروط:',
      '- كلمة واحدة فقط في كل سطر (بدون ترقيم، بدون نقاط، بدون شرح، بدون إيموجي).',
      '- كلمات واضحة ومميزة وممتعة للتلميح، وبدون تكرار.',
      '- أخرج قائمة الكلمات فقط مباشرة حتى أقدر أنسخها وألصقها في اللعبة.',
    ].join('\n');
  }

  const topicLine = cleanTopic ? ` about "${cleanTopic}"` : '';
  return [
    `Give me ${count} fun English secret words for a co-op one-word clue party game (like Bashword / Just One)${topicLine}.`,
    'Rules:',
    '- Output ONLY one single word per line (no numbering, no bullets, no explanations, no emojis).',
    '- Choose vivid, recognizable, non-duplicate nouns or concepts that are fun to give clues for.',
    '- Output the raw word list only so I can copy and paste it directly into the game.',
  ].join('\n');
}

export function parseWordList(rawText: string): string[] {
  const rawTokens = rawText.split(/\r?\n|,|،/);
  const seen = new Set<string>();
  const result: string[] = [];

  for (const token of rawTokens) {
    // Strip common AI list prefixes like "1. ", "2) ", "- ", "• ", "* "
    const cleaned = token
      .replace(/^\s*(?:\d+[\.\)\-:]\s*|[-•*–—]+\s*)/, '')
      .replace(/^["'`«»]+|["'`«»]+$/g, '')
      .trim();

    if (cleaned.length < 2 || cleaned.length > 32) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 200) break;
  }

  return result;
}

function getStorageKey(ownerKey: string): string {
  const safe = ownerKey.trim() || 'web-local';
  return `bashword_personal_packs_v1:${safe}`;
}

export function loadPersonalPacks(ownerKey: string): PersonalWordPack[] {
  try {
    const raw = localStorage.getItem(getStorageKey(ownerKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is PersonalWordPack =>
        Boolean(
          p &&
            typeof p.id === 'string' &&
            typeof p.name === 'string' &&
            (p.lang === 'ar' || p.lang === 'en') &&
            Array.isArray(p.words)
        )
    );
  } catch {
    return [];
  }
}

export function savePersonalPacks(ownerKey: string, packs: PersonalWordPack[]): void {
  try {
    localStorage.setItem(getStorageKey(ownerKey), JSON.stringify(packs.slice(0, 30)));
  } catch {
    // ignore storage quota errors
  }
}

export function upsertPersonalPack(
  ownerKey: string,
  pack: Omit<PersonalWordPack, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): { pack: PersonalWordPack; all: PersonalWordPack[] } {
  const list = loadPersonalPacks(ownerKey);
  const now = Date.now();
  const id = pack.id || `pp-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const existingIdx = list.findIndex((p) => p.id === id);

  const saved: PersonalWordPack = {
    id,
    name: pack.name.trim().slice(0, 30) || 'Custom Pack',
    lang: pack.lang,
    words: pack.words.slice(0, 200),
    createdAt: existingIdx >= 0 ? list[existingIdx].createdAt : now,
    updatedAt: now,
  };

  const next =
    existingIdx >= 0
      ? list.map((item, i) => (i === existingIdx ? saved : item))
      : [saved, ...list];

  savePersonalPacks(ownerKey, next);
  return { pack: saved, all: next };
}

export function deletePersonalPack(ownerKey: string, packId: string): PersonalWordPack[] {
  const next = loadPersonalPacks(ownerKey).filter((p) => p.id !== packId);
  savePersonalPacks(ownerKey, next);
  return next;
}

export function exportPackAsTextFile(pack: { name: string; words: string[] }): boolean {
  try {
    const safeName =
      pack.name
        .trim()
        .replace(/[\\/:*?"<>|]+/g, '_')
        .slice(0, 40) || 'bashword-pack';
    const content = pack.words.join('\n') + '\n';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}
