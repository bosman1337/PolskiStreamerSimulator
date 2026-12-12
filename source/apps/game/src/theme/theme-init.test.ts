import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import script from '../../public/theme-init.js?raw';
import { THEMES, THEME_STORAGE_KEY } from './themes';

// theme-init.js runs before React, straight from <head>; run it the same way here.
function runScript() {
  const element = document.createElement('script');
  element.textContent = script;
  document.head.append(element);
  element.remove();
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.dataset.theme = 'ciemny';
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('theme-init.js', () => {
  it.each(THEMES.map((theme) => theme.id))(
    'puts the saved theme %s on the page',
    (id) => {
      window.localStorage.setItem(THEME_STORAGE_KEY, id);

      runScript();

      expect(document.documentElement.dataset.theme).toBe(id);
    },
  );

  it('keeps the default when nothing is saved', () => {
    runScript();

    expect(document.documentElement.dataset.theme).toBe('ciemny');
  });

  it('ignores a saved value that is not a theme', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'neon');

    runScript();

    expect(document.documentElement.dataset.theme).toBe('ciemny');
  });

  it('keeps the default when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    runScript();

    expect(document.documentElement.dataset.theme).toBe('ciemny');
  });

  it('is loaded from <head> as a plain script of the same origin', async () => {
    const html = (await import('../../index.html?raw')).default;

    expect(html).toMatch(
      /<head>[\s\S]*<script src="\/theme-init\.js"><\/script>[\s\S]*<\/head>/,
    );
  });
});
