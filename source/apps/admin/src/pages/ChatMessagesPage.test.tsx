import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, enter, renderScreen } from '../test/render-screen';
import { ChatMessagesPage } from './ChatMessagesPage';

const MESSAGES = [
  {
    id: 'm1',
    text: 'bierz to',
    odklejka: { from: 0, to: 100 },
    moment: 'any',
    updatedByLogin: null,
  },
  {
    id: 'm2',
    text: 'GG {{gracz}}',
    odklejka: { from: 20, to: 60 },
    moment: 'success',
    updatedByLogin: 'anna',
  },
];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/admin/auth/me': ME,
    'GET /api/admin/chat-messages': () => Response.json({ items: MESSAGES }),
    ...extra,
  });
}

async function opened() {
  return screen.findByRole('table', { name: 'Wiadomości czatu' });
}

describe('ChatMessagesPage', () => {
  it('lists the messages with their range and moment', async () => {
    stub();
    renderScreen(<ChatMessagesPage />);
    const table = await opened();

    expect(within(table).getByText('GG {{gracz}}')).toBeTruthy();
    expect(within(table).getByText('20 do 60')).toBeTruthy();
    expect(
      within(table).getByText('Po sukcesie (także krytycznym)'),
    ).toBeTruthy();
    expect(within(table).getByText('Dowolny moment')).toBeTruthy();
    // Who changed it last; an item from before the author was kept has no one.
    expect(
      within(table).getByRole('columnheader', { name: 'Zmienił' }),
    ).toBeTruthy();
    expect(within(table).getByText('anna')).toBeTruthy();
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1] as HTMLElement).queryByText('anna')).toBeNull();
    await expectNoA11yViolations(document.body);
  });

  it('checks the text and the range before sending, with a preview of the text', async () => {
    const calls = stub();
    renderScreen(<ChatMessagesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj wiadomość' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Nowa wiadomość',
    });
    const text = within(dialog).getByLabelText(/^Wiadomość/);

    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(await within(dialog).findByText('Wpisz wiadomość.')).toBeTruthy();

    await enter(user, text, 'cykor {{nazwa}}');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Można tylko \{\{gracz\}\}/),
    ).toBeTruthy();

    await user.clear(text);
    await enter(user, text, 'GG {{gracz}}');
    expect(
      await within(dialog).findByText(
        'Tak zobaczy ją gracz: GG Szalony_Kabanos',
      ),
    ).toBeTruthy();

    await user.clear(within(dialog).getByLabelText(/^Odklejka, od/));
    await enter(user, within(dialog).getByLabelText(/^Odklejka, od/), '70');
    await user.clear(within(dialog).getByLabelText(/^Odklejka, do/));
    await enter(user, within(dialog).getByLabelText(/^Odklejka, do/), '30');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(
        'Początek nie może być większy od końca.',
      ),
    ).toBeTruthy();
    expect(calls.filter(({ key }) => key.startsWith('POST'))).toHaveLength(0);
    await expectNoA11yViolations(document.body);
  });

  it('describes the range field with the sentence that says what is wrong', async () => {
    stub();
    renderScreen(<ChatMessagesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj wiadomość' }));
    const dialog = await screen.findByRole('dialog');
    await enter(user, within(dialog).getByLabelText(/^Wiadomość/), 'GG');
    await user.clear(within(dialog).getByLabelText(/^Odklejka, do/));
    await enter(user, within(dialog).getByLabelText(/^Odklejka, do/), '101');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    const field = await within(dialog).findByLabelText(/^Odklejka, do/);
    await waitFor(() => {
      expect(field.getAttribute('aria-describedby')).toBeTruthy();
    });
    expect(within(dialog).getByText('Liczby muszą być od 0 do 100.').id).toBe(
      field.getAttribute('aria-describedby'),
    );
  });

  it('shows what the API refused in the moment', async () => {
    stub({
      'POST /api/admin/chat-messages': () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [{ path: 'moment', message: 'x' }],
          },
          { status: 400 },
        ),
    });
    renderScreen(<ChatMessagesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj wiadomość' }));
    const dialog = await screen.findByRole('dialog');
    await enter(user, within(dialog).getByLabelText(/^Wiadomość/), 'GG');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await within(dialog).findByText('Wybierz moment.')).toBeTruthy();
  });

  it('adds a message with its range and moment', async () => {
    const calls = stub({
      'POST /api/admin/chat-messages': () =>
        Response.json(
          {
            id: 'm3',
            text: 'LUL',
            odklejka: { from: 0, to: 40 },
            moment: 'failure',
          },
          { status: 201 },
        ),
    });
    renderScreen(<ChatMessagesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Dodaj wiadomość' }));
    const dialog = await screen.findByRole('dialog');

    await enter(user, within(dialog).getByLabelText(/^Wiadomość/), 'LUL');
    await user.clear(within(dialog).getByLabelText(/^Odklejka, do/));
    await enter(user, within(dialog).getByLabelText(/^Odklejka, do/), '40');
    await user.click(within(dialog).getByRole('combobox', { name: 'Moment' }));
    await user.click(
      await screen.findByRole('option', {
        name: 'Po porażce (także krytycznej)',
      }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText('Zapisano.')).toBeTruthy();
    expect(calls.find(({ key }) => key.startsWith('POST'))?.body).toEqual({
      text: 'LUL',
      odklejka: { from: 0, to: 40 },
      moment: 'failure',
    });
  });

  it('edits a message, and says in words what the API refused', async () => {
    let answer: () => Response = () =>
      Response.json(
        {
          statusCode: 400,
          error: 'validation_failed',
          message: 'x',
          details: [{ path: 'odklejka', message: 'x' }],
        },
        { status: 400 },
      );
    stub({ 'PUT /api/admin/chat-messages/m2': () => answer() });
    renderScreen(<ChatMessagesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Edytuj wiadomość „GG {{gracz}}”' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Edycja wiadomości',
    });

    expect(
      (within(dialog).getByLabelText(/^Wiadomość/) as HTMLTextAreaElement)
        .value,
    ).toBe('GG {{gracz}}');
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(
      await within(dialog).findByText(/Zakres odklejki jest nieprawidłowy/),
    ).toBeTruthy();

    answer = () => Response.json(MESSAGES[1]);
    await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
    expect(await screen.findByText('Zapisano.')).toBeTruthy();
  });

  it('removes a message after asking, and reports a failure', async () => {
    let fail = true;
    stub({
      'DELETE /api/admin/chat-messages/m1': () =>
        fail
          ? apiError(500, 'internal_error')
          : new Response(null, { status: 204 }),
    });
    renderScreen(<ChatMessagesPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Usuń wiadomość „bierz to”' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Usuń' }));
    expect(await within(dialog).findByText(/po stronie serwera/)).toBeTruthy();

    fail = false;
    await user.click(within(dialog).getByRole('button', { name: 'Usuń' }));
    expect(await screen.findByText('Usunięto.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});
