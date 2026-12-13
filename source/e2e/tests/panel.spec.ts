import { expect, test, type Page } from '@playwright/test';
import { PANEL_URL } from '../playwright.config.ts';
import { expectAccessible } from '../support/axe.ts';
import { mockApi, type Routes } from '../support/mock-api.ts';
import {
  ACCOUNTS,
  ADMIN,
  CHAT_MESSAGE,
  ENTRY_DETAIL,
  MASKED_WORD,
  OTHER,
  PHRASE,
  RANKING_PAGE,
  SETTINGS,
  SITUATION,
  SPONSOR,
  STATUS,
  SUPERADMIN,
  versionOf,
} from '../support/panel-fixtures.ts';

const ME = 'GET /api/admin/auth/me';

const LISTS: Routes = {
  'GET /api/health': { status: 'ok', version: '0.1.0', database: 'up' },
  'GET /api/admin/statuses': { items: [STATUS] },
  'GET /api/admin/sponsors': { items: [SPONSOR] },
  'GET /api/admin/nickname-phrases': { items: [PHRASE] },
  'GET /api/admin/chat-messages': { items: [CHAT_MESSAGE] },
  'GET /api/admin/masked-words': { items: [MASKED_WORD] },
  'GET /api/admin/situations': { items: [SITUATION] },
  'GET /api/admin/settings/gameplay': versionOf(2, SETTINGS),
  'GET /api/admin/settings/gameplay/versions': {
    items: [versionOf(2, SETTINGS), versionOf(1, SETTINGS)],
  },
  'GET /api/admin/settings/other': OTHER,
  'GET /api/admin/accounts': { items: ACCOUNTS },
  'GET /api/admin/ranking/entries': RANKING_PAGE,
};

async function signedIn(page: Page, who: typeof ADMIN | typeof SUPERADMIN) {
  return mockApi(page, { [ME]: who, ...LISTS });
}

test.describe('panel, signed out', () => {
  test('the login screen', async ({ page }) => {
    const api = await mockApi(page, {
      [ME]: {
        status: 401,
        body: { statusCode: 401, error: 'unauthorized', message: 'x' },
      },
    });
    await page.goto(PANEL_URL);
    await expect(page.getByLabel('Login')).toBeVisible();

    await expectAccessible(page, 'the login screen');
    expect(api.unlisted()).toEqual([]);
  });
});

// One screen of the menu each, as an admin; the superadmin sees two more (below).
const ADMIN_SCREENS = [
  ['the dashboard', '/', 'Pulpit'],
  ['the situations', '/sytuacje', 'Sytuacje'],
  ['the nickname phrases', '/frazy-ksywek', 'Frazy do ksywek'],
  ['the chat messages', '/wiadomosci-czatu', 'Wiadomości czatu'],
  ['the statuses', '/statusy', 'Statusy'],
  ['the sponsors', '/sponsorzy', 'Sponsorzy'],
  ['the masked words', '/zakazane-slowa', 'Zakazane słowa'],
  ['the placeholders', '/zmienne', 'Zmienne w tekstach'],
  ['the ranking', '/ranking', 'Ranking'],
  ['the account', '/konto', 'Konto'],
] as const;

test.describe('panel, as an admin', () => {
  for (const [name, path, heading] of ADMIN_SCREENS) {
    test(name, async ({ page }) => {
      const api = await signedIn(page, ADMIN);
      await page.goto(`${PANEL_URL}${path}`);
      await expect(
        page.getByRole('heading', { name: heading, level: 1 }),
      ).toBeVisible();
      await expect(page.getByRole('progressbar')).toHaveCount(0);

      await expectAccessible(page, name);
      expect(api.unlisted()).toEqual([]);
    });
  }
});

test.describe('panel, as the superadmin', () => {
  test('the administrators', async ({ page }) => {
    const api = await signedIn(page, SUPERADMIN);
    await page.goto(`${PANEL_URL}/administratorzy`);
    await expect(
      page.getByRole('cell', { name: 'ala', exact: true }),
    ).toBeVisible();

    await expectAccessible(page, 'the administrators');
    expect(api.unlisted()).toEqual([]);
  });

  test('the dialog of a new account', async ({ page }) => {
    const api = await signedIn(page, SUPERADMIN);
    await page.goto(`${PANEL_URL}/administratorzy`);
    await page.getByRole('button', { name: 'Nowe konto' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await expectAccessible(page, 'the dialog of a new account');
    expect(api.unlisted()).toEqual([]);
  });

  test('the settings', async ({ page }) => {
    const api = await signedIn(page, SUPERADMIN);
    await page.goto(`${PANEL_URL}/ustawienia`);
    await expect(
      page.getByRole('heading', { name: 'Ustawienia gry', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('progressbar')).toHaveCount(0);

    await expectAccessible(page, 'the settings');
    expect(api.unlisted()).toEqual([]);
  });

  test('the page of a ranking entry', async ({ page }) => {
    const api = await mockApi(page, {
      [ME]: ADMIN,
      ...LISTS,
      'GET /api/admin/ranking/entries/e1': ENTRY_DETAIL,
    });
    await page.goto(`${PANEL_URL}/ranking/e1`);
    await expect(
      page.getByRole('heading', { name: 'Wpis: KrólKebaba', level: 1 }),
    ).toBeVisible();
    await expect(page.getByRole('region', { name: 'Tydzień 1' })).toBeVisible();

    await expectAccessible(page, 'the page of a ranking entry');
    expect(api.unlisted()).toEqual([]);
  });
});
