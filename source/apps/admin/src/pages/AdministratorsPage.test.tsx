import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { enter, renderScreen } from '../test/render-screen';
import { AdministratorsPage } from './AdministratorsPage';

const LIST = 'GET /api/admin/accounts';
const ROOT = {
  id: 'a0',
  login: 'root',
  role: 'superadmin',
  mustChangePassword: false,
  lockedUntil: null,
  createdAt: '2026-01-01T10:00:00Z',
};
const ALA = {
  id: 'a1',
  login: 'ala',
  role: 'admin',
  mustChangePassword: true,
  lockedUntil: null,
  createdAt: '2026-02-01T10:00:00Z',
};
const BOLEK = {
  id: 'a2',
  login: 'bolek',
  role: 'admin',
  mustChangePassword: false,
  lockedUntil: '2026-12-13T20:15:00Z',
  createdAt: '2026-03-01T10:00:00Z',
};
// A dummy, not a password of anyone.
const FIRST = 'atrapa-atrapa-1';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

function stub(
  extra: Parameters<typeof stubApi>[0] = {},
  items: object[] = [ROOT, ALA, BOLEK],
) {
  return stubApi({ [LIST]: () => Response.json({ items }), ...extra });
}

const opened = () =>
  screen.findByRole('table', { name: 'Konta administratorów' });

function rowOf(login: string) {
  return screen.getByRole('row', { name: new RegExp(`^${login} `) });
}

describe('AdministratorsPage: the list', () => {
  it('lists the accounts with their state, and gives the superadmin no actions', async () => {
    stub();
    renderScreen(<AdministratorsPage />);
    const table = await opened();

    expect(
      screen.getByRole('heading', { name: 'Administratorzy' }),
    ).toBeTruthy();
    const root = within(table).getByRole('row', { name: /^root / });
    expect(within(root).getByText('superadmin')).toBeTruthy();
    expect(within(root).getByText('aktywne')).toBeTruthy();
    expect(within(root).queryByRole('button')).toBeNull();
    expect(
      within(rowOf('ala')).getByText('czeka na zmianę hasła'),
    ).toBeTruthy();
    expect(within(rowOf('ala')).getByText('administrator')).toBeTruthy();
    expect(within(rowOf('bolek')).getByText(/zablokowane do /)).toBeTruthy();
    expect(
      within(rowOf('bolek')).getByRole('button', { name: 'Usuń konto bolek' }),
    ).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('says why it could not load, and tries again', async () => {
    let first = true;
    stub({
      [LIST]: () => {
        if (first) {
          first = false;
          return apiError(500, 'server_error');
        }
        return Response.json({ items: [ROOT] });
      },
    });
    renderScreen(<AdministratorsPage />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'po stronie serwera',
    );
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    await opened();
  });
});

describe('AdministratorsPage: a new account', () => {
  it('creates an admin with the typed password and says to hand it over outside the panel', async () => {
    const calls = stub({
      'POST /api/admin/accounts': () =>
        Response.json({ ...ALA, id: 'a3', login: 'nowy' }, { status: 201 }),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await enter(user, screen.getByLabelText(/^Login/), '  NoWy ');
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(
      await screen.findByText(/Konto „nowy” zostało utworzone/),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.find((call) => call.key.startsWith('POST'))?.body).toEqual({
      login: 'nowy',
      password: FIRST,
    });
    // The list was loaded again.
    expect(calls.filter((call) => call.key === LIST)).toHaveLength(2);
  });

  it('checks the login and the password before it calls', async () => {
    const calls = stub();
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await enter(user, screen.getByLabelText(/^Login/), 'zażółć');
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), 'krótkie');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText(/bez polskich znaków/)).toBeTruthy();
    expect(screen.getByText(/co najmniej 12 znaków\.$/)).toBeTruthy();
    expect(calls.some((call) => call.key.startsWith('POST'))).toBe(false);
  });

  it('generates a password in the browser, shows it, and offers to copy it', async () => {
    stub();
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    // user-event puts its own clipboard on the window when it is set up.
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    const field = screen.getByLabelText(/^Pierwsze hasło/) as HTMLInputElement;
    expect(field.type).toBe('password');

    await user.click(screen.getByRole('button', { name: 'Wygeneruj hasło' }));

    expect(field.type).toBe('text');
    expect(field.value).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Kopiuj hasło' }));
    expect(write).toHaveBeenCalledWith(field.value);
    expect(
      await screen.findByRole('button', { name: 'Skopiowano' }),
    ).toBeTruthy();
    await user.click(screen.getByRole('switch', { name: 'Pokaż hasło' }));
    expect(field.type).toBe('password');
  });

  it('says so when the clipboard refuses', async () => {
    stub();
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
      new Error('no'),
    );
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await user.click(screen.getByRole('button', { name: 'Wygeneruj hasło' }));

    await user.click(screen.getByRole('button', { name: 'Kopiuj hasło' }));

    expect(await screen.findByText(/Nie udało się skopiować/)).toBeTruthy();
  });

  it('keeps the password nowhere: not in the storage, not in the log, and not in the next dialog', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const error = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    stub({
      'POST /api/admin/accounts': () => apiError(409, 'conflict'),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await enter(user, screen.getByLabelText(/^Login/), 'ala');
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    await screen.findByText('Ten login jest już zajęty.');

    expect(JSON.stringify({ ...window.localStorage })).not.toContain(FIRST);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(FIRST);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));

    expect(
      (screen.getByLabelText(/^Pierwsze hasło/) as HTMLInputElement).value,
    ).toBe('');
    for (const spy of [log, warn, error]) {
      expect(JSON.stringify(spy.mock.calls)).not.toContain(FIRST);
    }
  });

  it.each([
    [409, 'conflict', 'Ten login jest już zajęty.'],
    [422, 'password_too_short', /co najmniej 12 znaków/],
  ])('shows %i of the API by the field', async (status, error, text) => {
    stub({ 'POST /api/admin/accounts': () => apiError(status, error) });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await enter(user, screen.getByLabelText(/^Login/), 'nowy');
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);

    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText(text)).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('puts the 400 of the API next to the login, or above the form', async () => {
    stub({
      'POST /api/admin/accounts': () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [{ path: 'login', message: 'bad' }],
          },
          { status: 400 },
        ),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await enter(user, screen.getByLabelText(/^Login/), 'nowy');
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);

    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText(/Login jest nieprawidłowy/)).toBeTruthy();
  });

  it('says what went wrong for another failure', async () => {
    stub({ 'POST /api/admin/accounts': () => apiError(403, 'forbidden') });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Nowe konto' }));
    await enter(user, screen.getByLabelText(/^Login/), 'nowy');
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);

    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(
      await screen.findByText('Nie masz uprawnień do tej operacji.'),
    ).toBeTruthy();
  });
});

describe('AdministratorsPage: a new first password', () => {
  it('sets it, says the admin is signed out, and loads the list again', async () => {
    const calls = stub({
      'POST /api/admin/accounts/a1/reset-password': () => Response.json(ALA),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Nowe hasło dla ala' }),
    );
    expect(screen.queryByLabelText(/^Login/)).toBeNull();
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(
      await screen.findByText(/administrator został wylogowany/),
    ).toBeTruthy();
    expect(
      calls.find((call) => call.key.includes('reset-password'))?.body,
    ).toEqual({ password: FIRST });
    expect(calls.filter((call) => call.key === LIST)).toHaveLength(2);
  });

  it('says the account is gone on 404, and loads the list again', async () => {
    const calls = stub({
      'POST /api/admin/accounts/a1/reset-password': () =>
        apiError(404, 'not_found'),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Nowe hasło dla ala' }),
    );
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);

    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText(/Tego konta już nie ma/)).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.filter((call) => call.key === LIST)).toHaveLength(2);
  });

  it('refuses the superadmin account (409) in the form', async () => {
    stub({
      'POST /api/admin/accounts/a1/reset-password': () =>
        apiError(409, 'conflict'),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Nowe hasło dla ala' }),
    );
    await enter(user, screen.getByLabelText(/^Pierwsze hasło/), FIRST);

    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(await screen.findByText(/Konta superadmina nie można/)).toBeTruthy();
  });
});

describe('AdministratorsPage: removing', () => {
  it('asks first, then removes, and says it was done', async () => {
    const calls = stub({
      'DELETE /api/admin/accounts/a2': () =>
        new Response(null, { status: 204 }),
    });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Usuń konto bolek' }));

    const dialog = screen.getByRole('dialog', { name: /Usunąć konto „bolek”/ });
    expect(within(dialog).getByText(/wylogowany od razu/)).toBeTruthy();
    expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(false);
    await expectNoA11yViolations(document.body);
    await user.click(
      within(dialog).getByRole('button', { name: 'Usuń konto' }),
    );

    expect(
      await screen.findByText('Konto „bolek” zostało usunięte.'),
    ).toBeTruthy();
    expect(calls.filter((call) => call.key === LIST)).toHaveLength(2);
  });

  it('does nothing when the question is cancelled', async () => {
    const calls = stub();
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Usuń konto bolek' }));

    await user.click(screen.getByRole('button', { name: 'Anuluj' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(false);
  });

  it.each([
    [404, 'not_found', /Tego konta już nie ma/],
    [409, 'conflict', /Konta superadmina nie można usunąć/],
    [403, 'forbidden', /Nie masz uprawnień/],
  ])('says what happened on %i', async (status, error, text) => {
    stub({ 'DELETE /api/admin/accounts/a2': () => apiError(status, error) });
    renderScreen(<AdministratorsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Usuń konto bolek' }));

    await user.click(screen.getByRole('button', { name: 'Usuń konto' }));

    expect(await screen.findByText(text)).toBeTruthy();
  });
});
