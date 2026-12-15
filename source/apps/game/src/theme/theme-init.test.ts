import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_THEME, THEMES, THEME_STORAGE_KEY } from './themes';

// theme-init.js runs before React, straight from <head>. Importing it runs it, and
// lets the coverage report count it.
async function runScript() {
  vi.resetModules();
  await import('../../public/theme-init.js');
}

beforeEach(() => {
  window.localStorage.clear();
  // As index.html has it: the default, until the script puts a saved theme on the page.
  document.documentElement.dataset.theme = DEFAULT_THEME;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('theme-init.js', () => {
  it.each(THEMES.map((theme) => theme.id))(
    'puts the saved theme %s on the page',
    async (id) => {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);

      await runScript();

      expect(document.documentElement.dataset.theme).toBe(id);
    },
  );

  it('keeps the default when nothing is saved', async () => {
    await runScript();

    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME);
  });

  it('ignores a saved value that is not a theme', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon');

    await runScript();

    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME);
  });

  it('keeps the default when the browser blocks storage', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    await runScript();

    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME);
  });

  it('has index.html start in the default theme, Win98', async () => {
    const html = (await import('../../index.html?raw')).default;

    expect(DEFAULT_THEME).toBe('win98');
    expect(html).toContain(`data-theme="${DEFAULT_THEME}"`);
  });

  it('is loaded from <head> as a plain script of the same origin', async () => {
    const html = (await import('../../index.html?raw')).default;

    expect(html).toMatch(
      /<head>[\s\S]*<script src="\/theme-init\.js"><\/script>[\s\S]*<\/head>/,
    );
  });
});
