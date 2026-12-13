import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { ALA, ROOT, apiError, stubApi } from './test/api-stub';
import { expectNoA11yViolations } from './test/axe';

const HEALTH = () =>
  Response.json({ status: 'ok', version: '1.2.3', database: 'up' });
const NO_SESSION = () => apiError(401, 'unauthorized');

function renderPanel(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

/** Fills a field in one step: typing key by key is slow, and slower still on a busy CI. */
async function enter(
  user: ReturnType<typeof userEvent.setup>,
  field: HTMLElement,
  text: string,
) {
  await user.click(field);
  await user.paste(text);
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await enter(user, await screen.findByLabelText(/^Login/), 'ala');
  await enter(user, screen.getByLabelText(/^Hasło/), 'tajne-haslo-123');
  await user.click(screen.getByRole('button', { name: 'Zaloguj' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('opening the panel', () => {
  it('shows a status while the session is checked, then the login', async () => {
    stubApi({ 'GET /api/admin/auth/me': NO_SESSION });
    const { container } = renderPanel();

    expect(screen.getByRole('status').textContent).toContain('Sprawdzam sesję');
    expect(
      await screen.findByRole('heading', { name: 'Panel administratora' }),
    ).toBeTruthy();
    expect(
      screen.queryByText('Sesja wygasła. Zaloguj się ponownie.'),
    ).toBeNull();
    await expectNoA11yViolations(container);
  });

  it('goes straight to the panel when a session exists', async () => {
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ALA),
      'GET /api/health': HEALTH,
    });
    renderPanel();

    expect(await screen.findByRole('heading', { name: 'Pulpit' })).toBeTruthy();
    expect(screen.getByText('Witaj, ala.')).toBeTruthy();
    expect(await screen.findByText('1.2.3')).toBeTruthy();
  });

  it('shows the login when the API cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('offline'))),
    );
    renderPanel();

    expect(await screen.findByLabelText(/^Login/)).toBeTruthy();
  });
});

describe('login', () => {
  it('asks for both fields before calling the API', async () => {
    const user = userEvent.setup({ delay: null });
    const calls = stubApi({ 'GET /api/admin/auth/me': NO_SESSION });
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Zaloguj' }));

    expect(screen.getByText('Wpisz login.')).toBeTruthy();
    expect(screen.getByText('Wpisz hasło.')).toBeTruthy();
    expect(calls.map((call) => call.key)).toEqual(['GET /api/admin/auth/me']);
  });

  it('signs in and opens the panel', async () => {
    const user = userEvent.setup({ delay: null });
    const calls = stubApi({
      'GET /api/admin/auth/me': NO_SESSION,
      'POST /api/admin/auth/login': () => Response.json(ALA),
      'GET /api/health': HEALTH,
    });
    renderPanel();

    await signIn(user);

    expect(await screen.findByRole('heading', { name: 'Pulpit' })).toBeTruthy();
    expect(
      calls.find((call) => call.key === 'POST /api/admin/auth/login')?.body,
    ).toEqual({
      login: 'ala',
      password: 'tajne-haslo-123',
    });
  });

  it.each([
    [
      () => apiError(401, 'invalid_credentials'),
      'Nieprawidłowy login lub hasło.',
    ],
    [
      () => apiError(429, 'account_locked', { 'Retry-After': '900' }),
      'Spróbuj ponownie za 15 minut.',
    ],
    [
      () => apiError(429, 'too_many_requests', { 'Retry-After': '60' }),
      'Zbyt wiele prób. Spróbuj ponownie za minutę.',
    ],
    [() => apiError(500, 'internal_error'), 'Coś poszło nie tak'],
  ])('tells why a sign-in failed (%#)', async (answer, text) => {
    const user = userEvent.setup({ delay: null });
    stubApi({
      'GET /api/admin/auth/me': NO_SESSION,
      'POST /api/admin/auth/login': answer,
    });
    renderPanel();

    await signIn(user);

    expect((await screen.findByRole('alert')).textContent).toContain(text);
    expect(
      (screen.getByRole('button', { name: 'Zaloguj' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});

describe('forced password change', () => {
  const FIRST = { ...ALA, mustChangePassword: true };

  function fill(
    user: ReturnType<typeof userEvent.setup>,
    values: [string, string, string],
  ) {
    return (async () => {
      const currentField = await screen.findByLabelText(/^Obecne hasło/);
      if (values[0] !== '') await enter(user, currentField, values[0]);
      await enter(user, screen.getByLabelText(/^Nowe hasło/), values[1]);
      await enter(
        user,
        screen.getByLabelText(/^Powtórz nowe hasło/),
        values[2],
      );
      await user.click(screen.getByRole('button', { name: 'Zmień hasło' }));
    })();
  }

  it('shows only the change screen, with no menu', async () => {
    stubApi({ 'GET /api/admin/auth/me': () => Response.json(FIRST) });
    const { container } = renderPanel();

    expect(
      await screen.findByRole('heading', { name: 'Zmień hasło' }),
    ).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    await expectNoA11yViolations(container);
  });

  it.each([
    [
      ['stare-haslo-1', 'krotkie', 'krotkie'],
      'Hasło musi mieć co najmniej 12 znaków.',
    ],
    [
      ['stare-haslo-1', 'stare-haslo-1', 'stare-haslo-1'],
      'Nowe hasło musi być inne niż obecne.',
    ],
    [
      ['stare-haslo-1', 'nowe-haslo-1234', 'inne-haslo-1234'],
      'Hasła nie są takie same.',
    ],
    [['', 'nowe-haslo-1234', 'nowe-haslo-1234'], 'Wpisz obecne hasło.'],
    [
      ['stare-haslo-1', 'a'.repeat(129), 'a'.repeat(129)],
      'najwyżej 128 znaków',
    ],
    [
      // 65 emoji: 65 characters, but 130 UTF-16 code units, which the API refuses.
      ['stare-haslo-1', '😀'.repeat(65), '😀'.repeat(65)],
      'najwyżej 128 znaków',
    ],
    [
      // The current password has the same upper bound, checked before the call.
      ['😀'.repeat(65), 'nowe-haslo-1234', 'nowe-haslo-1234'],
      'najwyżej 128 znaków',
    ],
  ] as const)(
    'checks the form before calling the API (%#)',
    async (values, text) => {
      const user = userEvent.setup({ delay: null });
      const calls = stubApi({
        'GET /api/admin/auth/me': () => Response.json(FIRST),
      });
      renderPanel();

      await fill(user, [values[0], values[1], values[2]]);

      expect(screen.getByText(new RegExp(text))).toBeTruthy();
      expect(calls).toHaveLength(1);
    },
  );

  it.each([
    ['wrong_current_password', 'Obecne hasło jest nieprawidłowe.'],
    ['password_too_short', 'Hasło musi mieć co najmniej 12 znaków.'],
    ['password_not_new', 'Nowe hasło musi być inne niż obecne.'],
  ])('shows the answer %s next to the field', async (code, text) => {
    const user = userEvent.setup({ delay: null });
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(FIRST),
      'POST /api/admin/auth/change-password': () => apiError(422, code),
    });
    renderPanel();

    await fill(user, ['stare-haslo-1', 'nowe-haslo-1234', 'nowe-haslo-1234']);

    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('shows another failure as a message above the form', async () => {
    const user = userEvent.setup({ delay: null });
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(FIRST),
      'POST /api/admin/auth/change-password': () =>
        apiError(500, 'internal_error'),
    });
    renderPanel();

    await fill(user, ['stare-haslo-1', 'nowe-haslo-1234', 'nowe-haslo-1234']);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Coś poszło nie tak',
    );
  });

  it('opens the panel once the password is changed', async () => {
    const user = userEvent.setup({ delay: null });
    const calls = stubApi({
      'GET /api/admin/auth/me': () => Response.json(FIRST),
      'POST /api/admin/auth/change-password': () => Response.json(ALA),
      'GET /api/health': HEALTH,
    });
    renderPanel();

    await fill(user, ['stare-haslo-1', 'nowe-haslo-1234', 'nowe-haslo-1234']);

    expect(await screen.findByRole('heading', { name: 'Pulpit' })).toBeTruthy();
    expect(
      calls.find((call) => call.key === 'POST /api/admin/auth/change-password')
        ?.body,
    ).toEqual({
      currentPassword: 'stare-haslo-1',
      newPassword: 'nowe-haslo-1234',
    });
  });

  it('can sign out instead', async () => {
    const user = userEvent.setup({ delay: null });
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(FIRST),
      'POST /api/admin/auth/logout': () => new Response(null, { status: 204 }),
    });
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Wyloguj' }));

    expect(await screen.findByLabelText(/^Login/)).toBeTruthy();
  });

  it('sends a call refused with password_change_required to the change screen', async () => {
    // The account page asks /me again; this time the API wants the change first.
    const answers = [
      Response.json(ALA),
      apiError(403, 'password_change_required'),
    ];
    stubApi({
      'GET /api/admin/auth/me': () =>
        answers.shift() ?? apiError(500, 'internal_error'),
      'GET /api/health': HEALTH,
    });
    renderPanel('/konto');

    expect(
      await screen.findByRole('heading', { name: 'Zmień hasło' }),
    ).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('the panel', () => {
  it('shows an admin only the screens an admin may open', async () => {
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ALA),
      'GET /api/health': HEALTH,
    });
    const { container } = renderPanel();

    const menu = await screen.findByRole('navigation', { name: 'Menu panelu' });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Pulpit',
      'Sytuacje',
      'Frazy do ksywek',
      'Wiadomości czatu',
      'Statusy',
      'Sponsorzy',
      'Zakazane słowa',
      'Zmienne w tekstach',
      'Ranking',
      'Konto',
    ]);
    expect(screen.getByText('ala (administrator)')).toBeTruthy();
    await screen.findByText('1.2.3');
    await expectNoA11yViolations(container);
  });

  it('shows the superadmin the screens for superadmins too', async () => {
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ROOT),
      'GET /api/health': HEALTH,
    });
    renderPanel();

    const menu = await screen.findByRole('navigation', { name: 'Menu panelu' });
    expect(
      within(menu)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual([
      'Pulpit',
      'Sytuacje',
      'Frazy do ksywek',
      'Wiadomości czatu',
      'Statusy',
      'Sponsorzy',
      'Zakazane słowa',
      'Zmienne w tekstach',
      'Ranking',
      'Konto',
      'Administratorzy',
      'Ustawienia gry',
    ]);
  });

  it('marks the open screen in the menu and moves between screens', async () => {
    const user = userEvent.setup({ delay: null });
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ROOT),
      'GET /api/health': HEALTH,
      'GET /api/admin/accounts': () => Response.json({ items: [] }),
    });
    renderPanel();

    await user.click(
      await screen.findByRole('link', { name: 'Administratorzy' }),
    );

    expect(
      await screen.findByRole('heading', { name: 'Administratorzy' }),
    ).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Administratorzy' })
        .getAttribute('aria-current'),
    ).toBe('page');
    expect(
      screen.getByRole('link', { name: 'Pulpit' }).getAttribute('aria-current'),
    ).toBeNull();
  });

  it('refuses an admin who types the address of a superadmin screen', async () => {
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ALA),
    });
    renderPanel('/ustawienia');

    expect(
      await screen.findByRole('heading', { name: 'Brak uprawnień' }),
    ).toBeTruthy();
  });

  it('says so when the address is not a screen', async () => {
    stubApi({ 'GET /api/admin/auth/me': () => Response.json(ALA) });
    renderPanel('/nie-ma-takiego');

    expect(
      await screen.findByRole('heading', { name: 'Nie znaleziono strony' }),
    ).toBeTruthy();
  });

  it('signs out and returns to the login', async () => {
    const user = userEvent.setup({ delay: null });
    const calls = stubApi({
      'GET /api/admin/auth/me': () => Response.json(ALA),
      'GET /api/health': HEALTH,
      'POST /api/admin/auth/logout': () => new Response(null, { status: 204 }),
    });
    renderPanel();

    await user.click(await screen.findByRole('button', { name: 'Wyloguj' }));

    expect(await screen.findByLabelText(/^Login/)).toBeTruthy();
    expect(
      calls.some((call) => call.key === 'POST /api/admin/auth/logout'),
    ).toBe(true);
    expect(
      screen.queryByText('Sesja wygasła. Zaloguj się ponownie.'),
    ).toBeNull();
  });

  it('shows the server error on the dashboard when the API is down', async () => {
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ALA),
      'GET /api/health': () => apiError(503, 'service_unavailable'),
    });
    renderPanel();

    expect(
      await screen.findByText('Nie udało się połączyć z serwerem.'),
    ).toBeTruthy();
  });
});

describe('the account screen', () => {
  it('shows who is signed in, and changes the password', async () => {
    const user = userEvent.setup({ delay: null });
    stubApi({
      'GET /api/admin/auth/me': () => Response.json(ALA),
      'POST /api/admin/auth/change-password': () => Response.json(ALA),
    });
    renderPanel('/konto');

    expect(await screen.findByText('ala')).toBeTruthy();
    await enter(user, screen.getByLabelText(/^Obecne hasło/), 'stare-haslo-1');
    await enter(user, screen.getByLabelText(/^Nowe hasło/), 'nowe-haslo-1234');
    await enter(
      user,
      screen.getByLabelText(/^Powtórz nowe hasło/),
      'nowe-haslo-1234',
    );
    await user.click(screen.getByRole('button', { name: 'Zmień hasło' }));

    expect(await screen.findByText('Hasło zostało zmienione.')).toBeTruthy();
    expect(
      (screen.getByLabelText(/^Obecne hasło/) as HTMLInputElement).value,
    ).toBe('');
  });

  it('follows the one pattern for errors: a message and a way to try again', async () => {
    const user = userEvent.setup({ delay: null });
    let answers = 0;
    stubApi({
      'GET /api/admin/auth/me': () => {
        answers += 1;
        // The first call is the check at opening, the second the screen's own.
        if (answers === 2) return apiError(500, 'internal_error');
        return Response.json(ALA);
      },
    });
    renderPanel('/konto');

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Coś poszło nie tak',
    );
    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('ala')).toBeTruthy();
  });

  it('sends a person whose session ended to the login, and says why', async () => {
    let answers = 0;
    stubApi({
      'GET /api/admin/auth/me': () => {
        answers += 1;
        return answers === 1
          ? Response.json(ALA)
          : apiError(401, 'unauthorized');
      },
    });
    renderPanel('/konto');

    expect(await screen.findByLabelText(/^Login/)).toBeTruthy();
    expect(
      screen.getByText('Sesja wygasła. Zaloguj się ponownie.'),
    ).toBeTruthy();
  });
});
