import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, enter, renderScreen } from '../test/render-screen';
import { statusOptions } from '../content/StatusesLoad';
import { SponsorsPage } from './SponsorsPage';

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
const SPONSORS = [
  {
    id: 'p1',
    name: 'EnergyDrink',
    description: 'Daje {{gracz}} skrzydła.',
    odklejka: { from: 20, to: 60 },
    effects: [
      { kind: 'money', amount: 1500 },
      { kind: 'weeklyPayment', amount: 300 },
      { kind: 'grantStatus', statusId: 's2' },
    ],
    hidden: false,
    ...STAMP,
  },
  {
    id: 'p2',
    name: 'Kasyno',
    description: '',
    odklejka: { from: 0, to: 100 },
    effects: [{ kind: 'endCareer' }],
    hidden: true,
    ...STAMP,
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}, items = SPONSORS) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    'GET /api/admin/sponsors': () => Response.json({ items }),
    'GET /api/admin/statuses': () => Response.json({ items: STATUSES }),
    ...extra,
  });
}

const opened = () => screen.findByRole('table', { name: 'Sponsorzy' });

describe('statusOptions', () => {
  it('offers the visible statuses and the hidden ones a sponsor already names', () => {
    const all = STATUSES as never;
    expect(statusOptions(all, [])).toEqual([{ id: 's1', name: 'Zbanowany' }]);
    expect(statusOptions(all, ['s2', 'gone'])).toEqual([
      { id: 's1', name: 'Zbanowany' },
      { id: 's2', name: 'Stary (ukryty)' },
      { id: 'gone', name: 'Nieznany status' },
    ]);
    expect(statusOptions(all, ['gone', 'gone'])).toEqual([
      { id: 's1', name: 'Zbanowany' },
      { id: 'gone', name: 'Nieznany status' },
    ]);
  });
});

describe('SponsorsPage: the list', () => {
  it('lists the sponsors with their range and effects, the hidden ones only on request', async () => {
    stub();
    renderScreen(<SponsorsPage />);
    const table = await opened();

    expect(within(table).getByText('EnergyDrink')).toBeTruthy();
    expect(within(table).getByText('20 do 60')).toBeTruthy();
    expect(
      within(table).getByText(
        'kasa +1500 zł; +300 zł co tydzień; status „Stary”',
      ),
    ).toBeTruthy();
    expect(within(table).queryByText('Kasyno')).toBeNull();
    await expectNoA11yViolations(document.body);

    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }));
    expect(within(await opened()).getByText('Kasyno')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Przywróć sponsora „Kasyno”' }),
    ).toBeTruthy();
  });

  it('warns that the choice of a status is incomplete when the statuses did not load', async () => {
    stub({ 'GET /api/admin/statuses': () => apiError(500, 'internal_error') });
    renderScreen(<SponsorsPage />);
    await opened();

    expect(
      await screen.findByText(/wybór statusu do nadania jest niepełny/),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Spróbuj ponownie' }),
    ).toBeTruthy();
  });

  it('hides a sponsor after asking', async () => {
    const calls = stub({
      'DELETE /api/admin/sponsors/p1': () =>
        new Response(null, { status: 204 }),
    });
    renderScreen(<SponsorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Ukryj sponsora „EnergyDrink”' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Ukryć?' });
    expect(within(dialog).getByText(/Przestanie składać oferty/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Ukryj' }));

    expect(await screen.findByText('Ukryto.')).toBeTruthy();
    expect(
      calls.some(({ key }) => key === 'DELETE /api/admin/sponsors/p1'),
    ).toBe(true);
  });

  it('says why a sponsor cannot be restored when the name is taken', async () => {
    stub({
      'POST /api/admin/sponsors/p2/restore': () => apiError(409, 'conflict'),
    });
    renderScreen(<SponsorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }));

    await user.click(
      screen.getByRole('button', { name: 'Przywróć sponsora „Kasyno”' }),
    );

    expect(
      await screen.findByText(/jest już widoczny sponsor o tej nazwie/),
    ).toBeTruthy();
  });
});

describe('SponsorsPage: the form', () => {
  async function openNew() {
    const calls = stub({
      'POST /api/admin/sponsors': () =>
        Response.json({ ...SPONSORS[0], id: 'p9' }, { status: 201 }),
    });
    renderScreen(<SponsorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj sponsora' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nowy sponsor' });
    return { calls, user, dialog };
  }

  it('asks for a name, a range in order and at least one effect', async () => {
    const { calls, user, dialog } = await openNew();
    const save = () =>
      user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    await save();
    expect(await within(dialog).findByText('Wpisz nazwę.')).toBeTruthy();
    expect(
      within(dialog).getByText('Dodaj co najmniej jeden efekt.'),
    ).toBeTruthy();

    await enter(user, within(dialog).getByLabelText(/^Nazwa/), 'Sponsor');
    await user.clear(within(dialog).getByLabelText(/^Odklejka, od/));
    await enter(user, within(dialog).getByLabelText(/^Odklejka, od/), '80');
    await user.clear(within(dialog).getByLabelText(/^Odklejka, do/));
    await enter(user, within(dialog).getByLabelText(/^Odklejka, do/), '20');
    await save();

    expect(
      await within(dialog).findByText(
        'Początek nie może być większy od końca.',
      ),
    ).toBeTruthy();
    expect(calls.filter(({ key }) => key.startsWith('POST'))).toHaveLength(0);
    await expectNoA11yViolations(document.body);
  });

  it('saves a sponsor with effects of every kind it needs, a status among them', async () => {
    const { calls, user, dialog } = await openNew();
    await enter(user, within(dialog).getByLabelText(/^Nazwa/), 'Nowy sponsor');

    async function addEffect(index: number, kind: string) {
      await user.click(
        within(dialog).getByRole('button', { name: 'Dodaj efekt' }),
      );
      const group = within(dialog).getByRole('group', {
        name: `Efekt ${index}`,
      });
      await user.click(
        within(group).getByRole('combobox', { name: 'Rodzaj efektu' }),
      );
      await user.click(await screen.findByRole('option', { name: kind }));
      return group;
    }

    const money = await addEffect(1, 'Kasa, jednorazowo');
    await enter(user, within(money).getByLabelText(/^Kwota/), '1500');
    const equipment = await addEffect(2, 'Poziom sprzętu');
    await user.click(
      within(equipment).getByRole('combobox', { name: 'Sprzęt' }),
    );
    await user.click(await screen.findByRole('option', { name: 'Kamera' }));
    await enter(
      user,
      within(equipment).getByLabelText(/^Zmiana poziomów/),
      '-1',
    );
    expect(
      await within(equipment).findByText('Efekt: kamera \u22121 poziom'),
    ).toBeTruthy();
    const percent = await addEffect(3, 'Suby (procent), jednorazowo');
    await enter(user, within(percent).getByLabelText(/^Procent subów/), '8');
    await enter(user, within(percent).getByLabelText(/^Minimum/), '10');
    const granted = await addEffect(4, 'Nadaje status');
    await user.click(within(granted).getByRole('combobox', { name: 'Status' }));
    expect(screen.queryByRole('option', { name: /Stary/ })).toBeNull();
    await user.click(await screen.findByRole('option', { name: 'Zbanowany' }));
    expect(
      await within(granted).findByText('Efekt: status „Zbanowany”'),
    ).toBeTruthy();
    await addEffect(5, 'Koniec kariery');
    expect(within(dialog).getByText(/Kariera kończy się od razu/)).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('POST'))?.body).toEqual({
      name: 'Nowy sponsor',
      description: '',
      odklejka: { from: 0, to: 100 },
      effects: [
        { kind: 'money', amount: 1500 },
        { kind: 'equipment', item: 'camera', levels: -1 },
        { kind: 'subscriptionsPercent', percent: 8, minimum: 10 },
        { kind: 'grantStatus', statusId: 's1' },
        { kind: 'endCareer' },
      ],
    });
  });

  it('keeps a hidden status the sponsor already names, and says what the API refused', async () => {
    let answer: () => Response = () =>
      Response.json(
        {
          statusCode: 400,
          error: 'validation_failed',
          message: 'x',
          details: [
            { path: 'odklejka', message: 'x' },
            { path: 'effects.2.statusId', message: 'x' },
            { path: 'effects', message: 'x' },
          ],
        },
        { status: 400 },
      );
    stub({ 'PUT /api/admin/sponsors/p1': () => answer() });
    renderScreen(<SponsorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Edytuj sponsora „EnergyDrink”' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edycja sponsora',
    });

    expect(
      await within(dialog).findByText('Efekt: status „Stary (ukryty)”'),
    ).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Zakres odklejki jest nieprawidłowy/),
    ).toBeTruthy();
    expect(
      within(dialog).getByText(
        'Wybierz status, który istnieje i nie jest ukryty.',
      ),
    ).toBeTruthy();
    expect(
      within(dialog).getByText(/Lista efektów jest nieprawidłowa/),
    ).toBeTruthy();

    answer = () => apiError(409, 'conflict');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Sponsor o takiej nazwie już jest/),
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
  });
});
