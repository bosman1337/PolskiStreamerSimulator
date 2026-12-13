/**
 * Placeholders in a content text (docs/16-admin-content.md, "What is checked on every
 * text"): what the panel may offer in a field, and a preview with example values.
 */
import type { Gender } from '@pss/shared';

export type PlaceholderRule = 'none' | 'player' | 'full';

const TOKEN = /\{\{([^{}]*)\}\}/g;
/** The forms of the player's gender, either may be empty: the same shape as the API reads. */
const GENDER_FORMS = /^gracz:([^|{}]*)\|([^|{}]*)$/;

/** Names of side characters, in the order the texts number them. */
const SIDE_CHARACTERS = ['Wąsaty_Dzik77', 'KrolowaLodu', 'xXDarkPierogXx'];
const EXAMPLE_PLAYER = 'Szalony_Kabanos';

function allowed(token: string, rule: PlaceholderRule): boolean {
  if (rule === 'none') return false;
  if (token === 'gracz') return true;
  if (rule === 'player') return false;
  return (
    token === 'nazwa' ||
    token === 'nazwa2' ||
    token === 'nazwa3' ||
    GENDER_FORMS.test(token)
  );
}

/**
 * What is wrong with the placeholders of a text, in Polish; null when they are fine.
 * The API checks the same with the rule of the game, so this only saves a round trip.
 */
export function placeholderProblem(
  text: string,
  rule: PlaceholderRule,
): string | null {
  for (const [, token = ''] of text.matchAll(TOKEN)) {
    // The API reads a token as it is, so "{{ gracz }}" is refused there too.
    if (!allowed(token, rule)) {
      return rule === 'none'
        ? 'W tym polu nie ma zmiennych w nawiasach {{…}}.'
        : `Nieznana zmienna {{${token}}}.${hint(rule)}`;
    }
  }
  const rest = text.replace(TOKEN, '');
  if (rest.includes('{{') || rest.includes('}}')) {
    return 'Nawias {{ albo }} jest bez pary.';
  }
  return null;
}

function hint(rule: PlaceholderRule): string {
  return rule === 'player'
    ? ' Można tylko {{gracz}}.'
    : ' Można {{nazwa}}, {{nazwa2}}, {{nazwa3}}, {{gracz}} i {{gracz:a|b}}.';
}

/**
 * The text the way a player would read it, with example values: the player is
 * Szalony_Kabanos, the side characters are named, and a form for the player's gender
 * shows both ("gotowy/gotowa") unless the gender is given.
 */
export function previewText(text: string, gender?: Gender): string {
  return text.replace(TOKEN, (_all, token: string) => {
    if (token === 'gracz') return EXAMPLE_PLAYER;
    const side = /^nazwa(\d?)$/.exec(token);
    if (side) {
      const index = side[1] === '' ? 0 : Number(side[1]) - 1;
      return SIDE_CHARACTERS[index] ?? SIDE_CHARACTERS[0] ?? token;
    }
    const forms = GENDER_FORMS.exec(token);
    if (forms) {
      if (gender === 'male') return forms[1] ?? '';
      if (gender === 'female') return forms[2] ?? '';
      return `${forms[1]}/${forms[2]}`;
    }
    return `{{${token}}}`;
  });
}

/** One variable the panel offers: what it is, what a text gets in its place. */
export interface PlaceholderInfo {
  /** The way it is written in a text; the gender form has a template to fill in. */
  token: string;
  /** Short name for the palette. */
  name: string;
  description: string;
  /** A text with it, for the reference page. */
  example: string;
  /** Whether chat messages take it too (only the player's nickname). */
  inChat: boolean;
  /** Whether the palette asks for two forms before inserting it. */
  forms: boolean;
}

/** The variables of docs/rules/rul-7-texts.md, in the order the palette lists them. */
export const PLACEHOLDERS: readonly PlaceholderInfo[] = [
  {
    token: '{{gracz}}',
    name: 'Ksywka gracza',
    description: 'Ksywka gracza, taka jak wpisał ją na początku kariery.',
    example: 'Cześć, {{gracz}}!',
    inChat: true,
    forms: false,
  },
  {
    token: '{{gracz:forma męska|forma żeńska}}',
    name: 'Forma zależna od płci gracza',
    description:
      'Jedna z dwóch form, zależnie od płci gracza. Którakolwiek może być pusta, np. „Zrobił{{gracz:|a}}”.',
    example: 'Był{{gracz:eś|aś}} tam.',
    inChat: false,
    forms: true,
  },
  {
    token: '{{nazwa}}',
    name: 'Postać poboczna',
    description:
      'Wylosowana ksywka postaci pobocznej. Ta sama w tekście sytuacji, wyborach i wynikach; nigdy ksywka gracza.',
    example: 'Streamer {{nazwa}} wyzywa cię na pojedynek.',
    inChat: false,
    forms: false,
  },
  {
    token: '{{nazwa2}}',
    name: 'Druga postać poboczna',
    description: 'Kolejna ksywka, inna niż pozostałe w tej sytuacji.',
    example: '{{nazwa}} przegrywa. {{nazwa2}} się śmieje.',
    inChat: false,
    forms: false,
  },
  {
    token: '{{nazwa3}}',
    name: 'Trzecia postać poboczna',
    description: 'Trzecia ksywka, inna niż pozostałe w tej sytuacji.',
    example: '{{nazwa3}} dzwoni.',
    inChat: false,
    forms: false,
  },
];

/** The variables a text of the given kind takes: none, only the player, or all. */
export function placeholdersFor(rule: PlaceholderRule): PlaceholderInfo[] {
  if (rule === 'none') return [];
  return PLACEHOLDERS.filter((info) => rule === 'full' || info.inChat);
}

/** The token of the gender form: `{{gracz:eś|aś}}`. */
export function formsToken(male: string, female: string): string {
  return `{{gracz:${male}|${female}}}`;
}

/** What is wrong with the two forms of the player's gender, in Polish; null when fine. */
export function formsProblem(male: string, female: string): string | null {
  if (/[|{}]/.test(male + female)) {
    return 'Forma nie może zawierać znaków | { }.';
  }
  if (male === '' && female === '') {
    return 'Wpisz co najmniej jedną z form.';
  }
  return null;
}

/**
 * The text with `insertion` put where the cursor was (replacing what was selected), and
 * where the cursor goes after it.
 */
export function insertText(
  text: string,
  start: number,
  end: number,
  insertion: string,
): { text: string; caret: number } {
  const from = Math.min(Math.max(start, 0), text.length);
  const to = Math.min(Math.max(end, from), text.length);
  return {
    text: text.slice(0, from) + insertion + text.slice(to),
    caret: from + insertion.length,
  };
}
