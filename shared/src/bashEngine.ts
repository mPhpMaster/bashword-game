import {
  ClueEntry,
  ClueValidationResult,
  ClueWarning,
  WordEntry,
} from './types.js';
import {
  detectScript,
  levenshtein,
  normalizeForComparison,
} from './normalizer.js';

// Allowed characters in a single clue: Arabic letters/diacritics, Latin letters, digits, internal hyphen or apostrophe
const VALID_CLUE_CHARS = /^[\u0621-\u065F\u0670A-Za-z0-9]+(?:[-'][\u0621-\u065F\u0670A-Za-z0-9]+)*$/;

function containsVariant(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  // Require at least 3 normalized characters to avoid false positives on 2-letter words
  if (shorter.length >= 3 && longer.includes(shorter)) {
    return true;
  }
  return false;
}

/**
 * Validates a single clue against Crashword/Bashword rules before accepting submission.
 */
export function validateSingleClue(
  rawInput: string,
  secretWord: WordEntry,
  existingOwnNormalizedKeys: string[] = [],
  bannedNormalizedKeys: string[] = []
): ClueValidationResult {
  const cleanedText = rawInput.normalize('NFKC').trim();

  if (!cleanedText) {
    return { ok: false, errorCode: 'EMPTY', cleanedText: '', normalizedKey: '' };
  }

  if (/\s/.test(cleanedText)) {
    return {
      ok: false,
      errorCode: 'MULTIPLE_WORDS',
      cleanedText,
      normalizedKey: '',
    };
  }

  if (cleanedText.length > 28) {
    return {
      ok: false,
      errorCode: 'TOO_LONG',
      cleanedText,
      normalizedKey: '',
    };
  }

  if (!VALID_CLUE_CHARS.test(cleanedText)) {
    return {
      ok: false,
      errorCode: 'INVALID_CHARS',
      cleanedText,
      normalizedKey: '',
    };
  }

  const normalizedKey = normalizeForComparison(cleanedText);
  if (!normalizedKey) {
    return {
      ok: false,
      errorCode: 'INVALID_CHARS',
      cleanedText,
      normalizedKey: '',
    };
  }

  // Rule 2: Must not contain any form of the secret word (and vice versa)
  const secretNorm = normalizeForComparison(secretWord.word);
  if (containsVariant(normalizedKey, secretNorm)) {
    return {
      ok: false,
      errorCode: 'CONTAINS_SECRET',
      cleanedText,
      normalizedKey,
    };
  }

  // Rule 6: Must not be a direct translation / forbidden form of the secret word
  if (secretWord.forbidden && secretWord.forbidden.length > 0) {
    for (const f of secretWord.forbidden) {
      const fNorm = normalizeForComparison(f);
      if (containsVariant(normalizedKey, fNorm)) {
        return {
          ok: false,
          errorCode: 'TRANSLATION_OF_SECRET',
          cleanedText,
          normalizedKey,
        };
      }
    }
  }

  // In 3-player duo-clues mode, a player cannot submit the exact same clue twice
  if (existingOwnNormalizedKeys.includes(normalizedKey)) {
    return {
      ok: false,
      errorCode: 'DUPLICATE_OWN_SLOT',
      cleanedText,
      normalizedKey,
    };
  }

  // During a replacement refill round, cannot reuse a word that already crashed/failed
  if (bannedNormalizedKeys.includes(normalizedKey)) {
    return {
      ok: false,
      errorCode: 'ALREADY_BASHED_WORD',
      cleanedText,
      normalizedKey,
    };
  }

  return {
    ok: true,
    cleanedText,
    normalizedKey,
  };
}

/**
 * Evaluates all clues in a round:
 * 1. Auto-bashes exact normalized duplicates (linking them with bashGroupId).
 * 2. Applies peer-review flag votes (majority of clue-givers) to mark MANUAL_BASHED or INVALID_RULE.
 * 3. Attaches soft warnings (SIMILAR, CROSS_SCRIPT, LONG_WORD) for clue-givers during BASH_REVIEW.
 */
export function evaluateClues(
  clues: ClueEntry[],
  secretWord: WordEntry,
  activeClueGiverCount: number
): ClueEntry[] {
  // Group clues by normalizedKey
  const byKey = new Map<string, ClueEntry[]>();
  for (const clue of clues) {
    const list = byKey.get(clue.normalizedKey) ?? [];
    list.push(clue);
    byKey.set(clue.normalizedKey, list);
  }

  const bashGroupMap = new Map<string, string>();
  let groupCounter = 1;
  for (const [key, list] of byKey.entries()) {
    if (list.length > 1) {
      bashGroupMap.set(key, `bash-${groupCounter++}`);
    }
  }

  const voteThreshold = Math.max(1, Math.ceil(activeClueGiverCount / 2));

  // First pass: assign statuses
  const evaluated: ClueEntry[] = clues.map((clue) => {
    const groupId = bashGroupMap.get(clue.normalizedKey);
    if (groupId) {
      return {
        ...clue,
        status: 'AUTO_BASHED',
        bashGroupId: groupId,
        warnings: [],
      };
    }

    const voteEntries = Object.values(clue.flagVotes);
    if (voteEntries.length >= voteThreshold) {
      const bashVotes = voteEntries.filter((r) => r === 'BASH').length;
      return {
        ...clue,
        status: bashVotes >= voteEntries.length / 2 ? 'MANUAL_BASHED' : 'INVALID_RULE',
        bashGroupId: undefined,
        warnings: [],
      };
    }

    return {
      ...clue,
      status: 'VALID',
      bashGroupId: undefined,
      warnings: [],
    };
  });

  // Second pass: compute soft warnings on surviving VALID clues
  const validClues = evaluated.filter((c) => c.status === 'VALID');
  for (const clue of validClues) {
    const warnings = new Set<ClueWarning>();

    // Possible merged words (STOPDOINGTHIS)
    if (clue.rawText.length >= 14) {
      warnings.add('LONG_WORD');
    }

    // Cross-script warning (possible translation; proper nouns still allowed)
    const clueScript = detectScript(clue.rawText);
    if (
      (secretWord.lang === 'ar' && clueScript === 'en') ||
      (secretWord.lang === 'en' && clueScript === 'ar')
    ) {
      warnings.add('CROSS_SCRIPT');
    }

    // Similar clue warning (intentional misspelling like wurds/words, or near-duplicate)
    for (const other of validClues) {
      if (other.id === clue.id) continue;
      const a = clue.normalizedKey;
      const b = other.normalizedKey;
      if (a.length >= 4 && b.length >= 4) {
        const dist = levenshtein(a, b);
        if (dist === 1) {
          warnings.add('SIMILAR');
          break;
        }
        // Very close prefix stem (e.g. play vs playing, سريع vs سريعة)
        const shorter = a.length <= b.length ? a : b;
        const longer = a.length <= b.length ? b : a;
        if (
          shorter.length >= 4 &&
          longer.startsWith(shorter) &&
          longer.length - shorter.length <= 2
        ) {
          warnings.add('SIMILAR');
          break;
        }
      }
    }

    clue.warnings = Array.from(warnings);
  }

  return evaluated;
}

export function isGuessExactMatch(guessRaw: string, secretWord: WordEntry): boolean {
  const guessNorm = normalizeForComparison(guessRaw);
  const secretNorm = normalizeForComparison(secretWord.word);
  if (!guessNorm || !secretNorm) return false;
  return guessNorm === secretNorm;
}

export function isGuessCloseMatch(guessRaw: string, secretWord: WordEntry): boolean {
  const guessNorm = normalizeForComparison(guessRaw);
  const secretNorm = normalizeForComparison(secretWord.word);
  if (!guessNorm || !secretNorm) return false;
  if (guessNorm === secretNorm) return true;
  const minLen = Math.min(guessNorm.length, secretNorm.length);
  const dist = levenshtein(guessNorm, secretNorm);
  if (minLen >= 7) return dist <= 2;
  if (minLen >= 4) return dist <= 1;
  return false;
}
