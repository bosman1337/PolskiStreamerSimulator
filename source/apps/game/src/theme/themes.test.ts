import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  applyTheme,
  isThemeId,
  readStoredTheme,
  storeTheme,
} from './themes';

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('themes', () => {
  it('starts with the dark theme when nothing is saved', () => {
    expect(DEFAULT_THEME).toBe('ciemny');
    expect(readStoredTheme()).toBe('ciemny');
  });

  it('remembers the saved theme', () => {
    storeTheme('win98');

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('win98');
    expect(readStoredTheme()).toBe('win98');
  });

  it('ignores a saved value that is not a theme', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon');

    expect(readStoredTheme()).toBe(DEFAULT_THEME);
  });

  it('recognises only the three theme ids', () => {
    expect(['ciemny', 'jasny', 'win98'].every(isThemeId)).toBe(true);
    expect(isThemeId('neon')).toBe(false);
    expect(isThemeId(null)).toBe(false);
  });

  it('puts the theme on the page', () => {
    applyTheme('jasny');

    expect(document.documentElement.dataset.theme).toBe('jasny');
  });

  it('keeps working when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(readStoredTheme()).toBe(DEFAULT_THEME);
    expect(() => storeTheme('jasny')).not.toThrow();
  });
});
