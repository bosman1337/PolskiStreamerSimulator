import { expect, test, type Page } from '@playwright/test';
import { GAME_URL } from '../playwright.config.ts';
import { expectAccessible } from '../support/axe.ts';
import { careerAt, gameConfig, RANKING } from '../support/game-fixtures.ts';
import { mockApi, type Routes } from '../support/mock-api.ts';

// The three themes of the game (apps/game/src/theme/themes.ts) and what the browser keeps.
const THEMES = ['ciemny', 'jasny', 'win98'] as const;
const THEME_KEY = 'pss.theme';
// What a player gets who has not chosen a theme (docs/07-ui.md).
const DEFAULT_THEME = 'win98';
const ENTRY_KEY = 'pss.entryAccepted';
const TOKEN_KEY = 'pss.careerToken';

interface Visit {
  /** The 18+ warning was answered before. */
  entered?: boolean;
  /** A career token is kept, so the menu offers to continue. */
  token?: boolean;
  routes?: Routes;
}

/**
 * Opens the game as a player would find it, in one theme, with the API answered by fixtures.
 * `null` is a first visit: no theme is saved, so the default one is expected.
 */
async function open(page: Page, theme: string | null, visit: Visit = {}) {
  await page.addInitScript(
    ([themeKey, themeId, entryKey, tokenKey, entered, token]) => {
      if (themeId) window.localStorage.setItem(themeKey, themeId);
      if (entered) window.localStorage.setItem(entryKey, '1');
      if (token) window.localStorage.setItem(tokenKey, 'token-atrapa');
    },
    [
      THEME_KEY,
      theme ?? '',
      ENTRY_KEY,
      TOKEN_KEY,
      visit.entered ?? true,
      visit.token ?? false,
    ] as const,
  );
  const api = await mockApi(page, {
    'GET /api/config': gameConfig,
    'GET /api/nickname': { nickname: 'Szalony_Kabanos' },
    'GET /api/ranking': RANKING,
    ...visit.routes,
  });
  await page.goto(GAME_URL);
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    theme ?? DEFAULT_THEME,
  );
  return api;
}

test.describe('game, first visit with no saved theme', () => {
  test('opens in Win98, and the menu is accessible', async ({ page }) => {
    const api = await open(page, null);
    await expect(
      page.getByRole('button', { name: 'Nowa kariera' }),
    ).toBeVisible();
    // Nothing is saved until the player chooses.
    expect(
      await page.evaluate((key) => window.localStorage.getItem(key), THEME_KEY),
    ).toBeNull();

    await expectAccessible(page, 'the menu on a first visit');
    expect(api.unlisted()).toEqual([]);
  });

  test('the 18+ warning is accessible in the default theme', async ({
    page,
  }) => {
    const api = await open(page, null, { entered: false });
    await expect(
      page.getByRole('dialog', { name: 'Gra tylko dla dorosłych' }),
    ).toBeVisible();

    await expectAccessible(page, 'the 18+ warning on a first visit');
    expect(api.unlisted()).toEqual([]);
  });
});

for (const theme of THEMES) {
  test.describe(`game, theme ${theme}`, () => {
    test('the 18+ warning', async ({ page }) => {
      const api = await open(page, theme, { entered: false });
      await expect(
        page.getByRole('dialog', { name: 'Gra tylko dla dorosłych' }),
      ).toBeVisible();

      await expectAccessible(page, 'the 18+ warning');
      expect(api.unlisted()).toEqual([]);
    });

    test('the menu', async ({ page }) => {
      const api = await open(page, theme);
      await expect(
        page.getByRole('button', { name: 'Nowa kariera' }),
      ).toBeVisible();

      await expectAccessible(page, 'the menu');
      expect(api.unlisted()).toEqual([]);
    });

    test('a new career', async ({ page }) => {
      const api = await open(page, theme);
      await page.getByRole('button', { name: 'Nowa kariera' }).click();
      await expect(page.getByLabel('Ksywka')).toHaveValue('Szalony_Kabanos');

      await expectAccessible(page, 'a new career');
      expect(api.unlisted()).toEqual([]);
    });

    test('the settings', async ({ page }) => {
      const api = await open(page, theme);
      await page.getByRole('button', { name: 'Ustawienia' }).click();
      await expect(page.getByRole('switch').first()).toBeVisible();

      await expectAccessible(page, 'the settings');
      expect(api.unlisted()).toEqual([]);
    });

    test('the ranking', async ({ page }) => {
      const api = await open(page, theme);
      await page.getByRole('button', { name: 'Ranking' }).click();
      await expect(page.getByText('KrólKebaba')).toBeVisible();

      await expectAccessible(page, 'the ranking');
      expect(api.unlisted()).toEqual([]);
    });

    for (const step of [
      'situation',
      'outcome',
      'sponsorOffer',
      'betweenStreams',
      'summary',
    ] as const) {
      test(`a career step: ${step}`, async ({ page }) => {
        const api = await open(page, theme, {
          token: true,
          routes: { 'GET /api/careers/current': careerAt(step) },
        });
        await page
          .getByRole('button', {
            name: /Kontynuuj karierę|Wróć do podsumowania kariery/,
          })
          .click();
        await expect(page.getByRole('button', { name: 'Menu' })).toBeVisible();
        // The step is loaded again when the screen opens; wait for its own title.
        await expect(page.locator(`#step-${step}`)).toBeVisible();

        await expectAccessible(page, `the step ${step}`);
        expect(api.unlisted()).toEqual([]);
      });
    }
  });
}
