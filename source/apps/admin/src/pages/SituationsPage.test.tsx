import type { AdminSituationSummary } from '@pss/shared';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepSituation, NO_FILTER } from '../situations/filters';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, renderScreen } from '../test/render-screen';
import { SituationsPage } from './SituationsPage';

const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const STATUSES = [
  {
    id: 's1',
    name: 'Zbanowany',
    description: '',
    effects: [],
    hidden: false,
    ...STAMP,
  },
  {
    id: 's2',
    name: 'Stary',
    description: '',
    effects: [],
    hidden: true,
    ...STAMP,
  },
];
function situation(over: Record<string, unknown>) {
  return {
    id: 'a1',
    title: 'Hejter w czacie',
    enabled: true,
    odklejka: { from: 0, to: 100 },
    weeks: null,
    requiredStatusId: null,
    priority: false,
    hidden: false,
    updatedByLogin: 'anna',
    ...STAMP,
    ...over,
  };
}
const SITUATIONS = [
  situation({ id: 'a1', title: 'Hejter w czacie' }),
  situation({
    id: 'a2',
    title: 'Oferta od kasyna',
    enabled: false,
    odklejka: { from: 40, to: 70 },
    weeks: { from: 3, to: 10 },
    requiredStatusId: 's1',
    priority: true,
  }),
  situation({
    id: 'a3',
    title: 'Stara afera',
    hidden: true,
    requiredStatusId: 's2',
  }),
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}, items = SITUATIONS) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    'GET /api/admin/situations': () => Response.json({ items }),
    'GET /api/admin/statuses': () => Response.json({ items: STATUSES }),
    ...extra,
  });
}

const opened = () => screen.findByRole('table', { name: 'Sytuacje' });
const setup = () => userEvent.setup({ delay: null });

describe('keepSituation', () => {
  it('keeps everything with no filter and narrows by each field', () => {
    const plain = SITUATIONS[0] as AdminSituationSummary;
    const casino = SITUATIONS[1] as AdminSituationSummary;
    expect(keepSituation(NO_FILTER)(plain)).toBe(true);
    expect(keepSituation({ ...NO_FILTER, enabled: 'off' })(plain)).toBe(false);
    expect(keepSituation({ ...NO_FILTER, enabled: 'off' })(casino)).toBe(true);
    expect(keepSituation({ ...NO_FILTER, status: 'none' })(casino)).toBe(false);
    expect(keepSituation({ ...NO_FILTER, status: 's1' })(casino)).toBe(true);
    expect(keepSituation({ ...NO_FILTER, odklejka: '40' })(casino)).toBe(true);
    expect(keepSituation({ ...NO_FILTER, odklejka: '71' })(casino)).toBe(false);
    // Not a value of the scale: no filter at all.
    expect(keepSituation({ ...NO_FILTER, odklejka: '101' })(casino)).toBe(true);
    expect(keepSituation({ ...NO_FILTER, odklejka: 'x' })(casino)).toBe(true);
  });
});

describe('SituationsPage: the list', () => {
  it('lists the situations with their conditions, the hidden ones only on request', async () => {
    stub();
    renderScreen(<SituationsPage />);
    const table = await opened();

    expect(within(table).getByText('Hejter w czacie')).toBeTruthy();
    const row = within(table).getByText('Oferta od kasyna').closest('tr')!;
    expect(within(row).getByText('40 do 70')).toBeTruthy();
    expect(within(row).getByText('3 do 10')).toBeTruthy();
    expect(within(row).getByText('Zbanowany')).toBeTruthy();
    expect(within(row).getByText('Tak')).toBeTruthy();
    expect(within(row).getByText('Widoczna')).toBeTruthy();
    expect(within(table).queryByText('Stara afera')).toBeNull();
    expect(within(table).getByText('Zmienił')).toBeTruthy();
    expect(within(row).getByText('anna')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dodaj sytuację' })).toBeTruthy();
    // The coverage looks at all of them, the filters and the search do not narrow it.
    const coverage = screen.getByRole('region', { name: 'Pokrycie treści' });
    expect(coverage.textContent).toContain(
      'Wypadają: 1. Z wymaganym statusem: 0. Wyłączone: 1. Ukryte: 1.',
    );
    await expectNoA11yViolations(document.body);

    await setup().click(
      screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }),
    );
    const hidden = (await opened()).querySelectorAll('tr')[3]!;
    expect(within(hidden).getByText('Stara afera')).toBeTruthy();
    expect(within(hidden).getByText('Ukryta')).toBeTruthy();
    expect(within(hidden).getByText('Stary')).toBeTruthy();
  });

  it('says so when there are no situations', async () => {
    stub({}, []);
    renderScreen(<SituationsPage />);
    expect(
      await screen.findByText(/Nie ma jeszcze żadnej sytuacji/),
    ).toBeTruthy();
  });

  it('narrows the list by being switched on, by status and by odklejka', async () => {
    stub();
    renderScreen(<SituationsPage />);
    await opened();
    const user = setup();

    await user.click(screen.getByRole('combobox', { name: 'Włączenie' }));
    await user.click(screen.getByRole('option', { name: 'Tylko wyłączone' }));
    let table = await opened();
    expect(within(table).queryByText('Hejter w czacie')).toBeNull();
    expect(within(table).getByText('Oferta od kasyna')).toBeTruthy();

    await user.click(screen.getByRole('combobox', { name: 'Włączenie' }));
    await user.click(screen.getByRole('option', { name: 'Wszystkie' }));
    await user.click(screen.getByRole('combobox', { name: 'Wymagany status' }));
    await user.click(
      screen.getByRole('option', { name: 'Bez wymaganego statusu' }),
    );
    table = await opened();
    expect(within(table).getByText('Hejter w czacie')).toBeTruthy();
    expect(within(table).queryByText('Oferta od kasyna')).toBeNull();

    await user.click(screen.getByRole('combobox', { name: 'Wymagany status' }));
    await user.click(screen.getByRole('option', { name: 'Wszystkie' }));
    await user.click(screen.getByRole('textbox', { name: 'Odklejka gracza' }));
    await user.paste('90');
    table = await opened();
    expect(within(table).getByText('Hejter w czacie')).toBeTruthy();
    expect(within(table).queryByText('Oferta od kasyna')).toBeNull();
    expect(screen.getByText('Razem: 1')).toBeTruthy();
  });

  it('says when the filters keep nothing and when the odklejka is not a value', async () => {
    stub();
    renderScreen(<SituationsPage />);
    await opened();
    const user = setup();

    await user.click(screen.getByRole('textbox', { name: 'Odklejka gracza' }));
    await user.paste('300');
    expect(
      screen.getByText('Wpisz liczbę całkowitą od 0 do 100.'),
    ).toBeTruthy();
    expect(screen.getByText('Razem: 2')).toBeTruthy();

    await user.clear(screen.getByRole('textbox', { name: 'Odklejka gracza' }));
    await user.click(screen.getByRole('combobox', { name: 'Wymagany status' }));
    await user.click(screen.getByRole('option', { name: 'Stary (ukryty)' }));
    expect(
      await screen.findByText('Żadna pozycja nie spełnia wybranych filtrów.'),
    ).toBeTruthy();
  });

  it('warns when the statuses did not load, and the list still works', async () => {
    stub({ 'GET /api/admin/statuses': () => apiError(500, 'internal_error') });
    renderScreen(<SituationsPage />);
    const table = await opened();

    expect(
      await screen.findByText(/Nie udało się wczytać statusów/),
    ).toBeTruthy();
    expect(within(table).getByText('nieznany status')).toBeTruthy();
  });
});

describe('SituationsPage: the actions', () => {
  it('switches a situation off and on from the list', async () => {
    const calls = stub({
      'PUT /api/admin/situations/a1/enabled': () =>
        Response.json(situation({ enabled: false })),
    });
    renderScreen(<SituationsPage />);
    await opened();

    await setup().click(
      screen.getByRole('switch', { name: 'Włączona: Hejter w czacie' }),
    );
    expect(await screen.findByText('Sytuacja jest wyłączona.')).toBeTruthy();
    expect(
      calls.find((call) => call.key === 'PUT /api/admin/situations/a1/enabled')
        ?.body,
    ).toEqual({ enabled: false });
  });

  it('says what went wrong when it cannot be switched', async () => {
    stub({
      'PUT /api/admin/situations/a2/enabled': () => apiError(404, 'not_found'),
    });
    renderScreen(<SituationsPage />);
    await opened();
    const user = setup();

    await user.click(
      screen.getByRole('switch', { name: 'Włączona: Oferta od kasyna' }),
    );
    expect(
      await screen.findByText('Nie znaleziono żądanych danych.'),
    ).toBeTruthy();
    // The switch is free again.
    await waitFor(() =>
      expect(
        (
          screen.getByRole('switch', {
            name: 'Włączona: Oferta od kasyna',
          }) as HTMLInputElement
        ).disabled,
      ).toBe(false),
    );
  });

  it('hides a situation after asking, and restores it', async () => {
    const calls = stub({
      'DELETE /api/admin/situations/a1': () =>
        new Response(null, { status: 204 }),
      'POST /api/admin/situations/a3/restore': () =>
        Response.json(situation({ id: 'a3' })),
    });
    renderScreen(<SituationsPage />);
    await opened();
    const user = setup();

    await user.click(
      screen.getByRole('button', { name: 'Ukryj sytuację „Hejter w czacie”' }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Przestanie wypadać/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Ukryj' }));
    expect(await screen.findByText('Ukryto.')).toBeTruthy();

    await user.click(
      await screen.findByRole('switch', { name: 'Pokaż ukryte (1)' }),
    );
    await user.click(
      await screen.findByRole('button', {
        name: 'Przywróć sytuację „Stara afera”',
      }),
    );
    expect(await screen.findByText('Przywrócono.')).toBeTruthy();
    expect(calls.map((call) => call.key)).toContain(
      'POST /api/admin/situations/a3/restore',
    );
  });
});
