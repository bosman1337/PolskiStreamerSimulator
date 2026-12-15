export const THEMES = [
  {
    id: 'ciemny',
    label: 'Ciemny',
    description: 'Pokój początkującego, światło z monitora.',
  },
  {
    id: 'jasny',
    label: 'Jasny',
    description: 'Dopieszczone studio zawodowca.',
  },
  {
    id: 'win98',
    label: 'Win98',
    description: 'Program z czasów modemu.',
  },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];

/** The theme of a player who has not chosen one: Win98 (docs/07-ui.md). Keep index.html in step. */
export const DEFAULT_THEME: ThemeId = 'win98';

/** The theme is a preference kept in the browser (docs/08-tech.md, Privacy). */
export const THEME_STORAGE_KEY = 'pss.theme';

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

/** The saved theme, or the default when nothing valid is saved or storage is blocked. */
export function readStoredTheme(): ThemeId {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Remembers the choice. A blocked storage is not an error: the choice then lasts for the visit. */
export function storeTheme(theme: ThemeId): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Storage is blocked (private mode, full quota); keep going without it.
  }
}

/** Switches the theme variables on the page by setting `data-theme` on <html>. */
export function applyTheme(theme: ThemeId): void {
  document.documentElement.dataset.theme = theme;
}
