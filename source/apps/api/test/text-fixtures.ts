import type { MaskedWord, NicknamePhrase } from '@pss/shared';
import type { NicknameLimits } from '../src/rules/texts/nickname.js';

/** The phrases of docs/rules/rul-7-texts.md, sorted by id. */
export const PHRASES: NicknamePhrase[] = [
  { id: 'b1', kind: 'beginning', text: 'Szalony' },
  { id: 'b2', kind: 'beginning', text: 'Wąsaty' },
  { id: 'b3', kind: 'beginning', text: 'Zgryźliwy' },
  { id: 'e1', kind: 'ending', text: 'Kabanos' },
  { id: 'e2', kind: 'ending', text: 'Dzik' },
  { id: 'e3', kind: 'ending', text: 'Bóbr' },
];

/** The limits of the other settings: 3 to 20. */
export const LIMITS: NicknameLimits = {
  nicknameMinLength: 3,
  nicknameMaxLength: 20,
};

/** The harmless masked words of the specification. */
export const MASKED: MaskedWord[] = [
  { id: 'm1', word: 'kabanos', stem: false },
  { id: 'm2', word: 'dzik', stem: true },
  { id: 'm3', word: 'żubr', stem: false },
];
