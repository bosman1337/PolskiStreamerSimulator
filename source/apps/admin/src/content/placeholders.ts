/**
 * Placeholders in a content text (docs/16-admin-content.md, "What is checked on every
 * text"): what the panel may offer in a field, and a preview with example values.
 */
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
 * shows both ("gotowy/gotowa").
 */
export function previewText(text: string): string {
  return text.replace(TOKEN, (_all, token: string) => {
    if (token === 'gracz') return EXAMPLE_PLAYER;
    const side = /^nazwa(\d?)$/.exec(token);
    if (side) {
      const index = side[1] === '' ? 0 : Number(side[1]) - 1;
      return SIDE_CHARACTERS[index] ?? SIDE_CHARACTERS[0] ?? token;
    }
    const forms = GENDER_FORMS.exec(token);
    if (forms) return `${forms[1]}/${forms[2]}`;
    return `{{${token}}}`;
  });
}
