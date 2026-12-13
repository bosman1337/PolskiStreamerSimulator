import {
  cleanup,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, enter, renderScreen } from '../test/render-screen';
import { NicknamePhrasesPage } from './NicknamePhrasesPage';

const LIST = 'GET /api/admin/nickname-phrases';
const PHRASES = [
  { id: 'p1', text: 'Szalony', kind: 'beginning', maskedWords: [] },
  { id: 'p2', text: 'Kabanos', kind: 'ending', maskedWords: ['kaban'] },
  { id: 'p3', text: 'Pierog', kind: 'ending', maskedWords: [] },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}, items = PHRASES) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    [LIST]: () => Response.json({ items }),
    ...extra,
  });
}

async function opened() {
  return screen.findByRole('table', { name: 'Frazy do ksywek' });
}

describe('NicknamePhrasesPage: the list', () => {
  it('lists the phrases with their kind and a warning for a masked word', async () => {
    stub();
    renderScreen(<NicknamePhrasesPage />);
    const table = await opened();

    expect(within(table).getByText('Szalony')).toBeTruthy();
    expect(within(table).getAllByText('Koniec ksywki')).toHaveLength(2);
    expect(
      within(table).getByText('Uwaga: zawiera zakazane słowo (kaban)'),
    ).toBeTruthy();
    expect(screen.getByText('Razem: 3')).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('says that the list is empty', async () => {
    stub({}, []);
    renderScreen(<NicknamePhrasesPage />);

    expect(await screen.findByText(/Lista jest pusta/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dodaj frazę' })).toBeTruthy();
  });

  it('offers a retry when the list cannot be loaded', async () => {
    let fail = true;
    stub({
      [LIST]: () =>
        fail
          ? apiError(500, 'internal_error')
          : Response.json({ items: PHRASES }),
    });
    renderScreen(<NicknamePhrasesPage />);
    expect(await screen.findByText(/po stronie serwera/)).toBeTruthy();

    fail = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await opened()).toBeTruthy();
  });

  it('filters by the search, and says when nothing matches', async () => {
    stub();
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await enter(user, screen.getByLabelText('Szukaj frazy'), 'pier');
    expect(screen.getByText('Pasuje 1 z 3')).toBeTruthy();
    expect(screen.queryByText('Szalony')).toBeNull();

    await user.clear(screen.getByLabelText('Szukaj frazy'));
    await enter(user, screen.getByLabelText('Szukaj frazy'), 'xyz');
    expect(screen.getByText('Nic nie pasuje do wyszukiwania.')).toBeTruthy();
  });
});

describe('NicknamePhrasesPage: adding and editing', () => {
  it('checks the phrase before sending it', async () => {
    const calls = stub();
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nowa fraza' });

    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(await within(dialog).findByText('Wpisz frazę.')).toBeTruthy();

    await enter(user, within(dialog).getByLabelText(/^Fraza/), 'dwa słowa');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Tylko litery i cyfry, bez spacji/),
    ).toBeTruthy();
    expect(calls.map(({ key }) => key)).not.toContain(
      'POST /api/admin/nickname-phrases',
    );
    await expectNoA11yViolations(document.body);
  });

  it('adds a phrase, closes the form and reloads the list', async () => {
    let items = PHRASES;
    const calls = stub({
      [LIST]: () => Response.json({ items }),
      'POST /api/admin/nickname-phrases': ({ body }) => {
        items = [
          ...items,
          { id: 'p4', maskedWords: [], ...(body as object) },
        ] as typeof PHRASES;
        return Response.json(items[3], { status: 201 });
      },
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nowa fraza' });

    await enter(user, within(dialog).getByLabelText(/^Fraza/), '  Dzik77 ');
    await user.click(within(dialog).getByRole('combobox', { name: 'Rodzaj' }));
    await user.click(
      await screen.findByRole('option', { name: 'Koniec ksywki' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(await screen.findByText('Dzik77')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.find(({ key }) => key.startsWith('POST'))?.body).toEqual({
      text: 'Dzik77',
      kind: 'ending',
    });
  });

  it('warns when the saved phrase holds a masked word', async () => {
    stub({
      'POST /api/admin/nickname-phrases': () =>
        Response.json(
          {
            id: 'p9',
            text: 'Kabanosik',
            kind: 'ending',
            maskedWords: ['kaban'],
          },
          { status: 201 },
        ),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');

    await enter(user, within(dialog).getByLabelText(/^Fraza/), 'Kabanosik');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(
      await screen.findByText(/Zapisano\. Zawiera zakazane słowo: kaban/),
    ).toBeTruthy();
  });

  it('edits a phrase with all its fields, and shows its warning', async () => {
    const calls = stub({
      'PUT /api/admin/nickname-phrases/p2': () =>
        Response.json({
          id: 'p2',
          text: 'Kebab',
          kind: 'ending',
          maskedWords: [],
        }),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', {
        name: 'Edytuj frazę „Kabanos” (koniec ksywki)',
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edycja frazy' });

    expect(
      within(dialog).getByText(/Zawiera zakazane słowo: kaban/),
    ).toBeTruthy();
    const field = within(dialog).getByLabelText(/^Fraza/) as HTMLInputElement;
    expect(field.value).toBe('Kabanos');
    await user.clear(field);
    await enter(user, field, 'Kebab');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('PUT'))?.body).toEqual({
      text: 'Kebab',
      kind: 'ending',
    });
  });

  it.each([
    [
      apiError(409, 'conflict'),
      /taka fraza już jest.*jeden początek i jeden koniec/,
    ],
    [apiError(500, 'internal_error'), /po stronie serwera/],
    [apiError(403, 'forbidden'), /Nie masz uprawnień/],
  ])('says in words why the save failed (%#)', async (failure, text) => {
    stub({ 'POST /api/admin/nickname-phrases': () => failure.clone() });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');

    await enter(user, within(dialog).getByLabelText(/^Fraza/), 'Dzik');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await within(dialog).findByText(text)).toBeTruthy();
    // The form stays open with what was typed.
    expect(
      (within(dialog).getByLabelText(/^Fraza/) as HTMLInputElement).value,
    ).toBe('Dzik');
  });

  it('puts the words of the API next to the field it names', async () => {
    stub({
      'POST /api/admin/nickname-phrases': () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [
              {
                path: 'text',
                message: 'The text can have at most 18 characters.',
              },
            ],
          },
          { status: 400 },
        ),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');

    await enter(user, within(dialog).getByLabelText(/^Fraza/), 'Dzik');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(dialog).findByText(/najdłuższa ksywka minus dwa/),
    ).toBeTruthy();
  });

  it('closes the form without saving on Anuluj', async () => {
    const calls = stub();
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.filter(({ key }) => key.startsWith('POST'))).toHaveLength(0);
  });
});

describe('NicknamePhrasesPage: focus and double calls', () => {
  it('moves the focus to the heading after a removal, as the button is gone', async () => {
    let items = PHRASES;
    stub({
      [LIST]: () => Response.json({ items }),
      'DELETE /api/admin/nickname-phrases/p3': () => {
        items = items.filter(({ id }) => id !== 'p3');
        return new Response(null, { status: 204 });
      },
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', {
        name: 'Usuń frazę „Pierog” (koniec ksywki)',
      }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Usuń',
      }),
    );

    await screen.findByText('Usunięto.');
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Frazy do ksywek', level: 1 }),
      );
    });
  });

  it('moves the focus to the heading after a save too', async () => {
    stub({
      'PUT /api/admin/nickname-phrases/p1': () => Response.json(PHRASES[0]),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', {
        name: 'Edytuj frazę „Szalony” (początek ksywki)',
      }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Zapisz',
      }),
    );

    await screen.findByText('Zapisano.');
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Frazy do ksywek', level: 1 }),
      );
    });
  });

  it('sends one request when the form is submitted twice before the answer', async () => {
    let answer: (response: Response) => void = () => undefined;
    const calls = stub({
      'POST /api/admin/nickname-phrases': () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');
    await enter(user, within(dialog).getByLabelText(/^Fraza/), 'Dzik');

    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);
    fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

    expect(calls.filter(({ key }) => key.startsWith('POST'))).toHaveLength(1);
    answer(
      Response.json(
        { id: 'p9', text: 'Dzik', kind: 'beginning', maskedWords: [] },
        { status: 201 },
      ),
    );
    expect(await screen.findByText('Zapisano.')).toBeTruthy();
  });

  it('accepts a phrase typed with decomposed letters, as the API does', async () => {
    const calls = stub({
      'POST /api/admin/nickname-phrases': () =>
        Response.json(
          { id: 'p9', text: 'Żółw', kind: 'beginning', maskedWords: [] },
          { status: 201 },
        ),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');

    await enter(
      user,
      within(dialog).getByLabelText(/^Fraza/),
      'Z\u0307o\u0301łw',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('POST'))).toBeTruthy();
  });
});

describe('NicknamePhrasesPage: the length of a phrase', () => {
  it('does not name a number for a text that is far too long, as the limit is a setting', async () => {
    stub();
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj frazę' }));
    const dialog = await screen.findByRole('dialog');

    await enter(
      user,
      within(dialog).getByLabelText(/^Fraza/),
      'a'.repeat(4001),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(
      await within(dialog).findByText(/najdłuższa ksywka minus dwa/),
    ).toBeTruthy();
    expect(within(dialog).queryByText(/4000/)).toBeNull();
  });
});

describe('NicknamePhrasesPage: removing', () => {
  it('asks first, then removes and reloads', async () => {
    let items = PHRASES;
    const calls = stub({
      [LIST]: () => Response.json({ items }),
      'DELETE /api/admin/nickname-phrases/p3': () => {
        items = items.filter(({ id }) => id !== 'p3');
        return new Response(null, { status: 204 });
      },
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', {
        name: 'Usuń frazę „Pierog” (koniec ksywki)',
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Usunąć?' });
    expect(within(dialog).getByText(/Usunąć frazę „Pierog”\?/)).toBeTruthy();
    expect(calls.filter(({ key }) => key.startsWith('DELETE'))).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń' }));

    expect(await screen.findByText('Usunięto.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Pierog')).toBeNull());
  });

  it('keeps the phrase and explains when the API refuses (the last one of its kind)', async () => {
    stub({
      'DELETE /api/admin/nickname-phrases/p1': () => apiError(409, 'conflict'),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', {
        name: 'Usuń frazę „Szalony” (początek ksywki)',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Usuń' }));

    expect(
      await within(dialog).findByText(
        /co najmniej jeden początek i jeden koniec/,
      ),
    ).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Anuluj' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('Szalony')).toBeTruthy();
  });

  it('says in words when the call fails for another reason', async () => {
    stub({
      'DELETE /api/admin/nickname-phrases/p3': () =>
        apiError(500, 'internal_error'),
    });
    renderScreen(<NicknamePhrasesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', {
        name: 'Usuń frazę „Pierog” (koniec ksywki)',
      }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Usuń' }));

    expect(await within(dialog).findByText(/po stronie serwera/)).toBeTruthy();
  });
});
