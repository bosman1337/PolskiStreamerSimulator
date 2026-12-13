import { ContentError, castNamesUsed } from '../rules/index.js';
import { z } from 'zod';

// The checks on every text of the content API (docs/16-admin-content.md, "What is checked on
// every text"). The messages never repeat the text: the request may hold anything.

/** Which placeholders a field takes. */
export type Placeholders =
  /** None: the text is shown as it is. */
  | 'none'
  /** The player's nickname only (chat messages). */
  | 'player'
  /** Every placeholder of docs/04-events.md (descriptions). */
  | 'all';

const PLACEHOLDER = /\{\{[^{}]*\}\}/g;
const PLAYER = /\{\{gracz\}\}/g;
const BRACES = /\{\{|\}\}/;
/**
 * A control character, a line or paragraph separator (a text here is one line), or an invisible
 * format character such as the zero-width space, which could hide a word from the masking. The
 * joiner of emoji sequences (U+200D) is allowed.
 */
const CONTROL = /[\p{Cc}\p{Zl}\p{Zp}]|(?!\u200D)\p{Cf}/u;

/** What is wrong with the placeholders of a text, or null. */
export function placeholderProblem(
  text: string,
  allowed: Placeholders,
): string | null {
  if (allowed === 'none') {
    return BRACES.test(text) ? 'Placeholders are not allowed here.' : null;
  }
  if (allowed === 'player') {
    return BRACES.test(text.replace(PLAYER, ''))
      ? 'Only the placeholder of the player is allowed here.'
      : null;
  }
  try {
    // The rule the game fills the text with: an unknown placeholder throws.
    castNamesUsed([text]);
  } catch (error) {
    if (error instanceof ContentError) return 'A placeholder is not known.';
    throw error;
  }
  return BRACES.test(text.replace(PLACEHOLDER, ''))
    ? 'A placeholder is not closed.'
    : null;
}

interface TextRule {
  min: number;
  max: number;
  placeholders: Placeholders;
}

/** A text of the panel: trimmed and in NFC, as long as the rule says, one line. */
export function contentText({ min, max, placeholders }: TextRule) {
  return z
    .string()
    .transform((raw) => raw.normalize('NFC').trim())
    .pipe(
      z.string().superRefine((text, context) => {
        const length = [...text].length;
        if (length < min) {
          context.addIssue({
            code: 'custom',
            message:
              min === 1
                ? 'The text cannot be empty.'
                : `The text needs at least ${min} characters.`,
          });
        }
        if (length > max) {
          context.addIssue({
            code: 'custom',
            message: `The text can have at most ${max} characters.`,
          });
        }
        if (CONTROL.test(text)) {
          context.addIssue({
            code: 'custom',
            message: 'The text has a character that is not allowed.',
          });
        }
        const problem = placeholderProblem(text, placeholders);
        if (problem !== null) {
          context.addIssue({ code: 'custom', message: problem });
        }
      }),
    );
}

/** Letters and digits only (`\p{L}`, `\p{N}`): a phrase and a masked word. */
export const LETTERS_AND_DIGITS = /^[\p{L}\p{N}]+$/u;
