import { describe, expect, it } from 'vitest';
import {
  levenshtein,
  normalizeForComparison,
  validateSingleClue,
  evaluateClues,
  isGuessExactMatch,
  isGuessCloseMatch,
  ClueEntry,
  WordEntry,
} from '@bashword/shared';

const BOOK_EN: WordEntry = {
  id: 'en-1',
  word: 'Book',
  lang: 'en',
  category: 'Objects',
  difficulty: 'easy',
  forbidden: ['كتاب'],
};

const KITAB_AR: WordEntry = {
  id: 'ar-1',
  word: 'كتاب',
  lang: 'ar',
  category: 'أشياء',
  difficulty: 'easy',
  forbidden: ['book'],
};

describe('Normalizer (Arabic & English)', () => {
  it('normalizes Arabic hamza, diacritics, tatweel, taa marbuta, and definite article ال', () => {
    expect(normalizeForComparison('كِتَاب')).toBe('كتاب');
    expect(normalizeForComparison('الكتاب')).toBe('كتاب');
    expect(normalizeForComparison('كـــتاب')).toBe('كتاب');
    expect(normalizeForComparison('أحمد')).toBe(normalizeForComparison('احمد'));
    expect(normalizeForComparison('كرة')).toBe(normalizeForComparison('كره'));
    expect(normalizeForComparison('موسى')).toBe(normalizeForComparison('موسي'));
    // Preserves intrinsic ال in exceptions
    expect(normalizeForComparison('ألوان')).toBe('الوان');
  });

  it('normalizes English case, possessives, and simple plurals', () => {
    expect(normalizeForComparison('Books')).toBe('book');
    expect(normalizeForComparison('BOOK')).toBe('book');
    expect(normalizeForComparison('Cities')).toBe('city');
    expect(normalizeForComparison('Boxes')).toBe('box');
    expect(normalizeForComparison("Taylor's")).toBe('taylor');
    expect(normalizeForComparison('Glass')).toBe('glass');
  });

  it('computes Levenshtein distance accurately', () => {
    expect(levenshtein('words', 'wurds')).toBe(1);
    expect(levenshtein('coffee', 'coffee')).toBe(0);
    expect(levenshtein('laffy', 'taffy')).toBe(1);
  });
});

describe('Bash Engine — Single Clue Rules', () => {
  it('enforces single word rule and rejects multiple words', () => {
    const res = validateSingleClue('Taylor Swift', BOOK_EN);
    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('MULTIPLE_WORDS');

    const okProper = validateSingleClue('Taylor', BOOK_EN);
    expect(okProper.ok).toBe(true);
  });

  it('blocks clues containing any form of the secret word (and vice versa)', () => {
    expect(validateSingleClue('BOOKEND', BOOK_EN).errorCode).toBe('CONTAINS_SECRET');
    expect(validateSingleClue('Books', BOOK_EN).errorCode).toBe('CONTAINS_SECRET');
    expect(validateSingleClue('الكتاب', KITAB_AR).errorCode).toBe('CONTAINS_SECRET');
    expect(validateSingleClue('كتابة', KITAB_AR).errorCode).toBe('CONTAINS_SECRET');
  });

  it('blocks direct translations listed in forbidden variants', () => {
    expect(validateSingleClue('كتاب', BOOK_EN).errorCode).toBe('TRANSLATION_OF_SECRET');
    expect(validateSingleClue('Book', KITAB_AR).errorCode).toBe('TRANSLATION_OF_SECRET');
  });

  it('allows valid creative clues in Arabic and English', () => {
    expect(validateSingleClue('Library', BOOK_EN).ok).toBe(true);
    expect(validateSingleClue('مكتبة', KITAB_AR).ok).toBe(true);
    expect(validateSingleClue('صفحات', KITAB_AR).ok).toBe(true);
  });
});

describe('Bash Engine — Auto-Bash, Warnings & Peer Review', () => {
  const makeClue = (id: string, playerId: string, rawText: string): ClueEntry => ({
    id,
    playerId,
    slotIndex: 0,
    rawText,
    normalizedKey: normalizeForComparison(rawText),
    status: 'VALID',
    warnings: [],
    flagVotes: {},
  });

  it('auto-bashes duplicate clues across plurals/diacritics and assigns matching bashGroupId', () => {
    const clues = [
      makeClue('c1', 'p1', 'Library'),
      makeClue('c2', 'p2', 'libraries'),
      makeClue('c3', 'p3', 'Novel'),
    ];
    const evaluated = evaluateClues(clues, BOOK_EN, 3);
    expect(evaluated[0].status).toBe('AUTO_BASHED');
    expect(evaluated[1].status).toBe('AUTO_BASHED');
    expect(evaluated[0].bashGroupId).toBe(evaluated[1].bashGroupId);
    expect(evaluated[2].status).toBe('VALID');
  });

  it('auto-bashes Arabic clues with and without ال and diacritics', () => {
    const clues = [
      makeClue('c1', 'p1', 'قراءة'),
      makeClue('c2', 'p2', 'القِراءه'),
      makeClue('c3', 'p3', 'ورق'),
    ];
    const evaluated = evaluateClues(clues, KITAB_AR, 3);
    expect(evaluated[0].status).toBe('AUTO_BASHED');
    expect(evaluated[1].status).toBe('AUTO_BASHED');
    expect(evaluated[2].status).toBe('VALID');
  });

  it('attaches SIMILAR and LONG_WORD warnings on surviving clues for peer review', () => {
    const clues = [
      makeClue('c1', 'p1', 'words'),
      makeClue('c2', 'p2', 'wurds'),
      makeClue('c3', 'p3', 'STOPDOINGTHISNOW'),
    ];
    const evaluated = evaluateClues(clues, BOOK_EN, 3);
    expect(evaluated[0].warnings).toContain('SIMILAR');
    expect(evaluated[1].warnings).toContain('SIMILAR');
    expect(evaluated[2].warnings).toContain('LONG_WORD');
  });

  it('marks clue INVALID_RULE or MANUAL_BASHED when peer votes reach majority', () => {
    const clues = [makeClue('c1', 'p1', 'STOPDOINGTHIS'), makeClue('c2', 'p2', 'Paper')];
    clues[0].flagVotes = { p2: 'MERGED_WORDS', p3: 'MERGED_WORDS' };
    const evaluated = evaluateClues(clues, BOOK_EN, 3);
    expect(evaluated[0].status).toBe('INVALID_RULE');
    expect(evaluated[1].status).toBe('VALID');
  });

  it('detects exact and close guesses accurately', () => {
    expect(isGuessExactMatch('الكتاب', KITAB_AR)).toBe(true);
    expect(isGuessExactMatch('books', BOOK_EN)).toBe(true);
    expect(isGuessExactMatch('paper', BOOK_EN)).toBe(false);
    expect(isGuessCloseMatch('boook', BOOK_EN)).toBe(true);
  });
});
