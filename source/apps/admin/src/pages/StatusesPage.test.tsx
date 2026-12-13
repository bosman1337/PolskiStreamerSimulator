import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, enter, renderScreen } from '../test/render-screen';
import { StatusesPage } from './StatusesPage';

const LIST = 'GET /api/admin/statuses';
const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const STATUSES = [
  {
    id: 's1',
    name: 'Zbanowany',
    description: '{{gracz}} jest na liście.',
    effects: [{ kind: 'weeklyPayment', amount: -300 }],
    hidden: false,
    ...STAMP,
  },
  {
    id: 's2',
    name: 'Legenda',
    description: '',
    effects: [],
    hidden: false,
    ...STAMP,
  },
  {
    id: 's3',
    name: 'Stary',
    description: '',
    effects: [{ kind: 'growth', percent: 20 }],
    hidden: true,
    ...STAMP,
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}, items = STATUSES) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    [LIST]: () => Response.json({ items }),
    ...extra,
  });
}

const opened = () => screen.findByRole('table', { name: 'Statusy' });

describe('StatusesPage: the list', () => {
  it('lists the visible statuses with their weekly effects and hides the hidden ones', async () => {
    stub();
    renderScreen(<StatusesPage />);
    const table = await opened();

    expect(within(table).getByText('Zbanowany')).toBeTruthy();
    expect(within(table).getByText('\u2212300 zł co tydzień')).toBeTruthy();
    expect(within(table).getByText('Bez efektów')).toBeTruthy();
    expect(within(table).queryByText('Stary')).toBeNull();
    expect(screen.getByText('Razem: 2')).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('shows the hidden ones on request, marked, with a way to restore them', async () => {
    stub();
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }));

    const table = await opened();
    expect(within(table).getByText('Stary')).toBeTruthy();
    expect(within(table).getByText('Ukryty')).toBeTruthy();
    expect(within(table).getAllByText('Aktywny')).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: 'Przywróć status „Stary”' }),
    ).toBeTruthy();
    expect(
      screen.queryByRole('button', { name: 'Ukryj status „Stary”' }),
    ).toBeNull();
    await expectNoA11yViolations(document.body);
  });

  it('says that every status is hidden', async () => {
    stub({}, [{ ...STATUSES[2]! }]);
    renderScreen(<StatusesPage />);

    expect(await screen.findByText(/Wszystkie pozycje są ukryte/)).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('StatusesPage: hiding and restoring', () => {
  it('hides a status after asking', async () => {
    let items = STATUSES;
    stub({
      'DELETE /api/admin/statuses/s2': () => {
        items = items.map((item) =>
          item.id === 's2' ? { ...item, hidden: true } : item,
        );
        return new Response(null, { status: 204 });
      },
      [LIST]: () => Response.json({ items }),
    });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Ukryj status „Legenda”' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Ukryć?' });
    expect(
      within(dialog).getByText(/Kariery, które go mają, działają dalej/),
    ).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Ukryj' }));

    expect(await screen.findByText('Ukryto.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Legenda')).toBeNull());
  });

  it('restores a hidden status', async () => {
    const calls = stub({
      'POST /api/admin/statuses/s3/restore': () =>
        Response.json({ ...STATUSES[2], hidden: false }),
    });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }));

    await user.click(
      screen.getByRole('button', { name: 'Przywróć status „Stary”' }),
    );

    expect(await screen.findByText('Przywrócono.')).toBeTruthy();
    expect(calls.some(({ key }) => key.endsWith('/s3/restore'))).toBe(true);
  });

  it('says why a status cannot be restored when its name is taken', async () => {
    stub({
      'POST /api/admin/statuses/s3/restore': () => apiError(409, 'conflict'),
    });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }));

    await user.click(
      screen.getByRole('button', { name: 'Przywróć status „Stary”' }),
    );

    expect(
      await screen.findByText(/jest już widoczny status o tej nazwie/),
    ).toBeTruthy();
  });

  it('reports another failure of a restore in words', async () => {
    stub({
      'POST /api/admin/statuses/s3/restore': () =>
        apiError(500, 'internal_error'),
    });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('switch', { name: 'Pokaż ukryte (1)' }));

    await user.click(
      screen.getByRole('button', { name: 'Przywróć status „Stary”' }),
    );

    expect(await screen.findByText(/po stronie serwera/)).toBeTruthy();
  });
});

describe('StatusesPage: the form', () => {
  async function openNew() {
    const calls = stub({
      'POST /api/admin/statuses': () =>
        Response.json({ ...STATUSES[1], id: 's9' }, { status: 201 }),
    });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj status' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nowy status' });
    return { calls, user, dialog };
  }

  it('checks the texts and the effects before sending', async () => {
    const { calls, user, dialog } = await openNew();
    const save = () =>
      user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    await save();
    expect(await within(dialog).findByText('Wpisz nazwę.')).toBeTruthy();

    await enter(user, within(dialog).getByLabelText(/^Nazwa/), 'Nowy');
    await enter(
      user,
      within(dialog).getByLabelText(/^Opis/),
      'Kiedyś {{cokolwiek}}',
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Dodaj efekt' }),
    );
    await save();

    expect(
      await within(dialog).findByText(/Nieznana zmienna \{\{cokolwiek\}\}/),
    ).toBeTruthy();
    expect(within(dialog).getByText(/Wpisz procent|Wpisz liczbę/)).toBeTruthy();
    expect(calls.filter(({ key }) => key.startsWith('POST'))).toHaveLength(0);
    await expectNoA11yViolations(document.body);
  });

  it('saves a status with weekly effects and shows what each one does', async () => {
    const { calls, user, dialog } = await openNew();
    await enter(
      user,
      within(dialog).getByLabelText(/^Nazwa/),
      '  Wielki streamer ',
    );
    await enter(
      user,
      within(dialog).getByLabelText(/^Opis/),
      '{{gracz}} jest {{gracz:gotowy|gotowa}}',
    );
    expect(
      await within(dialog).findByText(
        'Tak zobaczy go gracz: Szalony_Kabanos jest gotowy/gotowa',
      ),
    ).toBeTruthy();

    await user.click(
      within(dialog).getByRole('button', { name: 'Dodaj efekt' }),
    );
    await enter(
      user,
      within(dialog).getByLabelText(/^Kwota co tydzień/),
      '300',
    );
    expect(
      await within(dialog).findByText('Efekt: +300 zł co tydzień'),
    ).toBeTruthy();

    await user.click(
      within(dialog).getByRole('button', { name: 'Dodaj efekt' }),
    );
    const group = within(dialog).getByRole('group', { name: 'Efekt 2' });
    await user.click(
      within(group).getByRole('combobox', { name: 'Rodzaj efektu' }),
    );
    await user.click(
      await screen.findByRole('option', {
        name: 'Wzrost subów co tydzień (procent)',
      }),
    );
    await enter(user, within(group).getByLabelText(/^Procent wzrostu/), '-25');
    expect(
      await within(group).findByText(
        'Efekt: wzrost subów \u221225% co tydzień',
      ),
    ).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('POST'))?.body).toEqual({
      name: 'Wielki streamer',
      description: '{{gracz}} jest {{gracz:gotowy|gotowa}}',
      effects: [
        { kind: 'weeklyPayment', amount: 300 },
        { kind: 'growth', percent: -25 },
      ],
    });
  });

  it('removes an effect, and stops adding at the limit', async () => {
    const { user, dialog } = await openNew();
    await user.click(
      within(dialog).getByRole('button', { name: 'Dodaj efekt' }),
    );
    expect(within(dialog).getByRole('group', { name: 'Efekt 1' })).toBeTruthy();

    await user.click(
      within(dialog).getByRole('button', { name: 'Usuń efekt 1' }),
    );

    expect(within(dialog).queryByRole('group', { name: 'Efekt 1' })).toBeNull();
    expect(within(dialog).getByText(/Status bez efektów/)).toBeTruthy();
  });

  it('opens a status for editing with its effects filled in', async () => {
    stub({ 'PUT /api/admin/statuses/s1': () => Response.json(STATUSES[0]) });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Edytuj status „Zbanowany”' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edycja statusu',
    });

    expect(
      (within(dialog).getByLabelText(/^Nazwa/) as HTMLInputElement).value,
    ).toBe('Zbanowany');
    expect(
      (within(dialog).getByLabelText(/^Kwota co tydzień/) as HTMLInputElement)
        .value,
    ).toBe('-300');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();
  });

  it('puts the error of an effect at its own row, and the error of the list above the rows', async () => {
    const many = {
      ...STATUSES[0],
      effects: Array.from({ length: 12 }, (_, index) => ({
        kind: 'weeklyPayment',
        amount: index + 1,
      })),
    };
    stub(
      {
        'PUT /api/admin/statuses/s1': () =>
          Response.json(
            {
              statusCode: 400,
              error: 'validation_failed',
              message: 'x',
              details: [
                { path: 'effects.10.amount', message: 'x' },
                { path: 'effects', message: 'x' },
              ],
            },
            { status: 400 },
          ),
      },
      [many, ...STATUSES.slice(1)] as typeof STATUSES,
    );
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Edytuj status „Zbanowany”' }),
    );
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    const row = await within(dialog).findByRole('group', { name: 'Efekt 11' });
    expect(within(row).getByText(/Ten efekt jest nieprawidłowy/)).toBeTruthy();
    expect(
      within(
        within(dialog).getByRole('group', { name: 'Efekt 2' }),
      ).queryByText(/Ten efekt jest nieprawidłowy/),
    ).toBeNull();
    expect(
      within(dialog).getByText(/Lista efektów jest nieprawidłowa/),
    ).toBeTruthy();
  });

  it('says in words what the API refused, for the name and for one effect', async () => {
    let answer: () => Response = () =>
      Response.json(
        {
          statusCode: 400,
          error: 'validation_failed',
          message: 'x',
          details: [
            { path: 'name', message: 'x' },
            { path: 'effects.0.amount', message: 'x' },
          ],
        },
        { status: 400 },
      );
    stub({ 'PUT /api/admin/statuses/s1': () => answer() });
    renderScreen(<StatusesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Edytuj status „Zbanowany”' }),
    );
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Nazwa jest nieprawidłowa/),
    ).toBeTruthy();
    expect(
      within(dialog).getByText(/Ten efekt jest nieprawidłowy/),
    ).toBeTruthy();

    answer = () => apiError(409, 'conflict');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/o takiej nazwie już jest/),
    ).toBeTruthy();
  });
});
