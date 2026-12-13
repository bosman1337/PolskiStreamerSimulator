import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SituationsPage } from '../pages/SituationsPage';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, renderScreen } from '../test/render-screen';
import { FULL_SITUATION } from '../test/situations';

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
const SUMMARY = Object.fromEntries(
  Object.entries(FULL_SITUATION).filter(
    ([key]) => !['choices', 'text', 'sourceNote'].includes(key),
  ),
);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    'GET /api/admin/situations': () => Response.json({ items: [SUMMARY] }),
    'GET /api/admin/statuses': () => Response.json({ items: STATUSES }),
    'GET /api/admin/situations/a1': () => Response.json(FULL_SITUATION),
    ...extra,
  });
}

const setup = () => userEvent.setup({ delay: null });
const group = (name: string) => within(screen.getByRole('group', { name }));
/** Changes a field in one event: typing key by key is slow, and slower on a busy CI. */
const fill = (scope: ReturnType<typeof within>, label: RegExp, value: string) =>
  fireEvent.change(scope.getByLabelText(label), { target: { value } });

async function openForm(name: string) {
  await screen.findByRole('table', { name: 'Sytuacje' });
  await setup().click(screen.getByRole('button', { name }));
}

// The form is big, and a busy CI runner takes more than the default 15 s over its axe check and edits.
const SLOW = { timeout: 60_000 };

describe('SituationForm: a new situation', SLOW, () => {
  it('is added with a roll in one choice and a loss in the other', async () => {
    const calls = stub({
      'POST /api/admin/situations': () =>
        Response.json(FULL_SITUATION, { status: 201 }),
    });
    renderScreen(<SituationsPage />);
    await openForm('Dodaj sytuację');
    const user = setup();
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Nowa sytuacja' }),
    );
    await expectNoA11yViolations(document.body);

    fill(dialog, /^Tytuł/, 'Hejter');
    fill(dialog, /^Treść sytuacji/, '{{nazwa}} pisze hejt.');
    expect(
      dialog.getByText(/Tak zobaczy go gracz: Wąsaty_Dzik77 pisze hejt\./),
    ).toBeTruthy();

    fill(group('Wybór 1'), /^Tekst przycisku/, 'Odpowiadam');
    for (const [tier, text] of [
      ['krytyczna porażka', 'Wtopa.'],
      ['porażka', 'Słabo.'],
      ['sukces', 'Dobrze.'],
      ['krytyczny sukces', 'Świetnie.'],
    ] as const) {
      fill(group(`Wybór 1: ${tier}`), /^Tekst wyniku/, text);
    }

    fill(group('Wybór 2'), /^Tekst przycisku/, 'Ignoruję');
    await user.click(
      within(screen.getByRole('group', { name: 'Wybór 2' })).getByRole(
        'combobox',
        {
          name: 'Rodzaj wyboru',
        },
      ),
    );
    await user.click(screen.getByRole('option', { name: 'Bez rzutu' }));
    const result = group('Wybór 2: wynik');
    fill(result, /^Tekst wyniku/, 'Cisza.');
    await user.click(result.getByRole('button', { name: 'Dodaj efekt' }));
    fill(result, /^Kwota \(zł\)/, '-100');
    expect(result.getByText('Efekt: kasa −100 zł')).toBeTruthy();

    await user.click(dialog.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();

    const body = calls.find(
      (call) => call.key === 'POST /api/admin/situations',
    )?.body;
    expect(body).toEqual({
      title: 'Hejter',
      text: '{{nazwa}} pisze hejt.',
      enabled: true,
      odklejka: { from: 0, to: 100 },
      weeks: null,
      requiredStatusId: null,
      priority: false,
      sourceNote: null,
      choices: [
        {
          kind: 'rolled',
          label: 'Odpowiadam',
          cost: 0,
          requirements: { odklejka: null, statusId: null },
          situationType: 'talking',
          threshold: 10,
          outcomes: {
            criticalFailure: { text: 'Wtopa.', effects: [] },
            failure: { text: 'Słabo.', effects: [] },
            success: { text: 'Dobrze.', effects: [] },
            criticalSuccess: { text: 'Świetnie.', effects: [] },
          },
        },
        {
          kind: 'noRoll',
          label: 'Ignoruję',
          cost: 0,
          requirements: { odklejka: null, statusId: null },
          outcome: {
            text: 'Cisza.',
            effects: [{ kind: 'money', amount: -100 }],
          },
        },
      ],
    });
  });

  it('says what is missing and sends nothing', async () => {
    const calls = stub();
    renderScreen(<SituationsPage />);
    await openForm('Dodaj sytuację');
    const dialog = within(await screen.findByRole('dialog'));

    await setup().click(dialog.getByRole('button', { name: 'Zapisz' }));

    expect(await dialog.findByText('Wpisz tytuł.')).toBeTruthy();
    expect(dialog.getByText('Wpisz treść sytuacji.')).toBeTruthy();
    expect(
      dialog.getByText(
        'Formularz ma błędy. Popraw pola zaznaczone na czerwono.',
      ),
    ).toBeTruthy();
    expect(group('Wybór 1').getByText('Wpisz tekst przycisku.')).toBeTruthy();
    expect(calls.some((call) => call.key.startsWith('POST'))).toBe(false);

    // The sentence goes away when the field is changed.
    fill(dialog, /^Tytuł/, 'Hejter');
    expect(dialog.queryByText('Wpisz tytuł.')).toBeNull();
  });

  it('adds and removes choices, two to three, and shows only what a kind needs', async () => {
    stub();
    renderScreen(<SituationsPage />);
    await openForm('Dodaj sytuację');
    const user = setup();
    const dialog = within(await screen.findByRole('dialog'));

    expect(dialog.getByRole('button', { name: 'Usuń wybór 1' })).toHaveProperty(
      'disabled',
      true,
    );
    await user.click(dialog.getByRole('button', { name: 'Dodaj wybór' }));
    expect(group('Wybór 3')).toBeTruthy();
    expect(
      dialog.getByRole('button', { name: 'Najwyżej 3 wybory' }),
    ).toHaveProperty('disabled', true);
    expect(group('Wybór 3').getByLabelText(/^Próg rzutu/)).toBeTruthy();

    await user.click(dialog.getByRole('button', { name: 'Usuń wybór 3' }));
    expect(screen.queryByRole('group', { name: 'Wybór 3' })).toBeNull();

    await user.click(
      group('Wybór 1').getByRole('checkbox', {
        name: 'Wymaga odklejki w zakresie',
      }),
    );
    expect(
      group('Wybór 1').getByRole('group', { name: 'Odklejka gracza' }),
    ).toBeTruthy();
    await user.click(
      dialog.getByRole('switch', { name: 'Tylko w wybranych tygodniach' }),
    );
    expect(dialog.getByRole('group', { name: 'Tygodnie' })).toBeTruthy();
  });

  it('turns what the API refuses into sentences at the fields', async () => {
    stub({
      'POST /api/admin/situations': () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [
              { path: 'title', message: 'x' },
              { path: 'choices', message: 'x' },
              { path: 'choices.1.outcome.effects', message: 'x' },
              {
                path: 'choices.0.outcomes.success.effects.0.statusId',
                message: 'x',
              },
            ],
          },
          { status: 400 },
        ),
    });
    renderScreen(<SituationsPage />);
    await openForm('Dodaj sytuację');
    const user = setup();
    const dialog = within(await screen.findByRole('dialog'));
    fill(dialog, /^Tytuł/, 'Hejter');
    fill(dialog, /^Treść sytuacji/, 'Tekst');
    for (const choice of [1, 2]) {
      fill(group(`Wybór ${choice}`), /^Tekst przycisku/, `Opcja ${choice}`);
    }
    for (const tier of [
      'krytyczna porażka',
      'porażka',
      'sukces',
      'krytyczny sukces',
    ]) {
      for (const choice of [1, 2]) {
        fill(group(`Wybór ${choice}: ${tier}`), /^Tekst wyniku/, 'Wynik.');
      }
    }
    await user.click(dialog.getByRole('button', { name: 'Zapisz' }));

    expect(await dialog.findByText(/Tytuł jest nieprawidłowy/)).toBeTruthy();
    expect(dialog.getByText(/Sytuacja ma mieć 2 albo 3 wybory/)).toBeTruthy();
  });
});

describe('SituationForm: a situation that exists', SLOW, () => {
  it('opens with what it has, keeps a hidden status it names and saves with the choice ids', async () => {
    const calls = stub({
      'PUT /api/admin/situations/a1': () => Response.json(FULL_SITUATION),
    });
    renderScreen(<SituationsPage />);
    await openForm('Edytuj sytuację „Hejter w czacie”');
    const user = setup();
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edycja sytuacji' }),
    );

    expect((dialog.getByLabelText(/^Tytuł/) as HTMLInputElement).value).toBe(
      'Hejter w czacie',
    );
    expect(
      dialog.getAllByRole('combobox', { name: 'Wymagany status' })[0]
        ?.textContent,
    ).toBe('Stary (ukryty)');
    expect(group('Wybór 2').getByText('Efekt: kasa −100 zł')).toBeTruthy();
    expect(
      group('Wybór 1: krytyczna porażka').getByText(
        'Efekt: −50 zł co tydzień przez 4 tygodnie',
      ),
    ).toBeTruthy();

    fill(dialog, /^Tytuł/, 'Hejter 2');
    await user.click(dialog.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();

    const body = calls.find(
      (call) => call.key === 'PUT /api/admin/situations/a1',
    )?.body as
      { title: string; choices: { id: string; kind: string }[] } | undefined;
    expect(body?.title).toBe('Hejter 2');
    expect(body?.choices.map(({ id, kind }) => [id, kind])).toEqual([
      ['c1', 'rolled'],
      ['c2', 'noRoll'],
    ]);
  });

  it('takes the roll, the cost and the requirements of a choice', async () => {
    const calls = stub({
      'PUT /api/admin/situations/a1': () => Response.json(FULL_SITUATION),
    });
    renderScreen(<SituationsPage />);
    await openForm('Edytuj sytuację „Hejter w czacie”');
    const user = setup();
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Edycja sytuacji' }),
    );
    const first = group('Wybór 1');

    fill(first, /^Koszt/, '5');
    fill(first, /^Próg rzutu/, '15');
    await user.click(first.getByRole('combobox', { name: /^Rodzaj sytuacji/ }));
    await user.click(screen.getByRole('option', { name: 'Granie (komputer)' }));
    await user.click(
      first.getByRole('checkbox', { name: 'Wymaga odklejki w zakresie' }),
    );
    fill(first, /^Odklejka gracza, od/, '20');
    fill(first, /^Odklejka gracza, do/, '70');
    await user.click(first.getByRole('combobox', { name: 'Wymagany status' }));
    await user.click(screen.getByRole('option', { name: 'Zbanowany' }));
    // The other choice is the one the player can always take, as the API wants.
    const second = group('Wybór 2');
    fill(second, /^Koszt/, '0');
    await user.click(
      second.getByRole('checkbox', { name: 'Wymaga odklejki w zakresie' }),
    );
    await user.click(second.getByRole('combobox', { name: 'Wymagany status' }));
    await user.click(screen.getByRole('option', { name: 'Brak' }));
    await user.click(dialog.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();

    const body = calls.find(
      (call) => call.key === 'PUT /api/admin/situations/a1',
    )?.body as { choices: Record<string, unknown>[] } | undefined;
    expect(body?.choices[0]).toMatchObject({
      id: 'c1',
      cost: 5,
      threshold: 15,
      situationType: 'gaming',
      requirements: { odklejka: { from: 20, to: 70 }, statusId: 's1' },
    });
    expect(body?.choices[1]).toMatchObject({
      id: 'c2',
      cost: 0,
      requirements: { odklejka: null, statusId: null },
    });
  });

  it('is copied into a new situation without the ids of the choices', async () => {
    const calls = stub({
      'POST /api/admin/situations': () =>
        Response.json(FULL_SITUATION, { status: 201 }),
    });
    renderScreen(<SituationsPage />);
    await openForm('Duplikuj sytuację „Hejter w czacie”');
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Nowa sytuacja z kopii' }),
    );

    expect((dialog.getByLabelText(/^Tytuł/) as HTMLInputElement).value).toBe(
      'Hejter w czacie (kopia)',
    );
    await setup().click(dialog.getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();

    const body = calls.find((call) => call.key === 'POST /api/admin/situations')
      ?.body as { choices: Record<string, unknown>[] } | undefined;
    expect(body?.choices.map((choice) => 'id' in choice)).toEqual([
      false,
      false,
    ]);
  });

  it('says so when it cannot be loaded, and loads again on request', async () => {
    let attempt = 0;
    stub({
      'GET /api/admin/situations/a1': () =>
        ++attempt === 1
          ? apiError(404, 'not_found')
          : Response.json(FULL_SITUATION),
    });
    renderScreen(<SituationsPage />);
    await openForm('Edytuj sytuację „Hejter w czacie”');
    const user = setup();

    expect(
      await screen.findByText('Nie znaleziono żądanych danych.'),
    ).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));
    expect(
      await screen.findByRole('dialog', { name: 'Edycja sytuacji' }),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes the loading window on request', async () => {
    stub({ 'GET /api/admin/situations/a1': () => apiError(404, 'not_found') });
    renderScreen(<SituationsPage />);
    await openForm('Edytuj sytuację „Hejter w czacie”');
    await screen.findByText('Nie znaleziono żądanych danych.');

    await setup().click(screen.getByRole('button', { name: 'Zamknij' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
