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
import { enter, renderScreen } from '../test/render-screen';
import { OTHER, SETTINGS, versionOf } from '../test/settings';
import { SettingsPage } from './SettingsPage';

const CURRENT = 'GET /api/admin/settings/gameplay';
const VERSIONS = 'GET /api/admin/settings/gameplay/versions';
const SAVE = 'POST /api/admin/settings/gameplay';
const OTHER_GET = 'GET /api/admin/settings/other';

const OLD = { ...SETTINGS, careerLengthWeeks: 40 };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The settings as the API holds them: version 1 and 2, the newest first. */
function stub(extra: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/admin/auth/me': () =>
      Response.json({
        login: 'root',
        role: 'superadmin',
        mustChangePassword: false,
      }),
    [CURRENT]: () => Response.json(versionOf(2)),
    [VERSIONS]: () =>
      Response.json({
        items: [versionOf(2), versionOf(1, OLD, 'root')],
      }),
    [OTHER_GET]: () => Response.json(OTHER),
    ...extra,
  });
}

const posts = (calls: { key: string; body: unknown }[]) =>
  calls.filter(({ key }) => key === SAVE);

async function opened() {
  return screen.findByRole('heading', { name: 'Ustawienia rozgrywki' });
}

const field = (label: RegExp) => screen.getByLabelText(label);

describe('SettingsPage: the gameplay settings', () => {
  it('shows the current version in a form and the versions behind it', async () => {
    stub();
    renderScreen(<SettingsPage />);
    await opened();

    expect(
      screen.getByRole('heading', { name: 'Ustawienia gry', level: 1 }),
    ).toBeTruthy();
    expect(screen.getByText(/Bieżąca wersja:/).textContent).toContain('2');
    expect((field(/^Długość kariery/) as HTMLInputElement).value).toBe('52');
    expect((field(/^Limit bankructwa/) as HTMLInputElement).value).toBe(
      '-1000',
    );
    expect(screen.getByRole('group', { name: 'Punkt startu 2' })).toBeTruthy();
    const table = screen.getByRole('table', {
      name: 'Wersje ustawień rozgrywki',
    });
    expect(within(table).getByText('2 (bieżąca)')).toBeTruthy();
    expect(within(table).getByText('root')).toBeTruthy();
    expect(
      within(table).queryByRole('button', { name: /wersję 2/ }),
    ).toBeNull();
    expect(
      within(table).getByRole('button', {
        name: 'Wczytaj do formularza: wersja 1',
      }),
    ).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('says so when the settings did not load and loads them again', async () => {
    let failing = true;
    stub({
      [CURRENT]: () =>
        failing ? apiError(500, 'server_error') : Response.json(versionOf(2)),
    });
    renderScreen(<SettingsPage />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    failing = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await opened()).toBeTruthy();
  });

  it('saves a change as a new version, based on the one it was filled from', async () => {
    let current = versionOf(2);
    const calls = stub({
      [CURRENT]: () => Response.json(current),
      [SAVE]: ({ body }) => {
        const { settings } = body as { settings: typeof SETTINGS };
        current = versionOf(3, settings, 'root');
        return Response.json(current, { status: 201 });
      },
    });
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.clear(field(/^Długość kariery/));
    await enter(user, field(/^Długość kariery/), '30');
    await user.click(
      screen.getByRole('button', { name: 'Zapisz jako nową wersję' }),
    );

    expect(await screen.findByText(/Zapisano jako wersję 3/)).toBeTruthy();
    expect(posts(calls)).toHaveLength(1);
    expect(posts(calls)[0]?.body).toEqual({
      basedOnVersion: 2,
      settings: { ...SETTINGS, careerLengthWeeks: 30 },
    });
    // The form starts again from the version that was saved.
    expect(await screen.findByText(/Bieżąca wersja:/)).toBeTruthy();
    await waitFor(() => {
      expect((field(/^Długość kariery/) as HTMLInputElement).value).toBe('30');
    });
  });

  it('says that nothing changed when the API answers with the current version (200)', async () => {
    const calls = stub({ [SAVE]: () => Response.json(versionOf(2)) });
    renderScreen(<SettingsPage />);
    await opened();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Zapisz jako nową wersję' }));

    expect(await screen.findByText(/Nic się nie zmieniło/)).toBeTruthy();
    expect(screen.getByText(/nie zapisano nowej/)).toBeTruthy();
    expect(posts(calls)).toHaveLength(1);
  });

  it('sends one save for a double click', async () => {
    let release: () => void = () => undefined;
    const calls = stub({
      [SAVE]: () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(Response.json(versionOf(2)));
        }) as unknown as Response,
    });
    renderScreen(<SettingsPage />);
    await opened();
    const button = screen.getByRole('button', {
      name: 'Zapisz jako nową wersję',
    });
    const user = userEvent.setup({ delay: null });

    await user.dblClick(button);
    release();

    expect(await screen.findByText(/Nic się nie zmieniło/)).toBeTruthy();
    expect(posts(calls)).toHaveLength(1);
  });

  it('loads the newest version after a conflict and says the changes were not saved (409)', async () => {
    let current = versionOf(2);
    stub({
      [CURRENT]: () => Response.json(current),
      [VERSIONS]: () =>
        Response.json({ items: [current, versionOf(1, OLD, 'root')] }),
      [SAVE]: () => {
        current = versionOf(3, { ...SETTINGS, livingCosts: 300 }, 'ola');
        return apiError(409, 'conflict');
      },
    });
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.clear(field(/^Długość kariery/));
    await enter(user, field(/^Długość kariery/), '30');

    await user.click(
      screen.getByRole('button', { name: 'Zapisz jako nową wersję' }),
    );

    expect(
      await screen.findByText(/Ktoś zapisał w międzyczasie nowszą wersję/),
    ).toBeTruthy();
    await waitFor(() => {
      expect((field(/^Koszty życia/) as HTMLInputElement).value).toBe('300');
    });
    expect((field(/^Długość kariery/) as HTMLInputElement).value).toBe('52');
  });

  it('checks the form before it sends anything, and says which fields to fix', async () => {
    const calls = stub();
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.clear(field(/^Długość kariery/));
    await enter(user, field(/^Długość kariery/), '600');
    await user.clear(field(/^Limit bankructwa/));
    await enter(user, field(/^Limit bankructwa/), '1000');

    await user.click(
      screen.getByRole('button', { name: 'Zapisz jako nową wersję' }),
    );

    expect(await screen.findByText(/Pola do poprawy: 2\./)).toBeTruthy();
    expect(screen.getByText(/od 1 do 520/)).toBeTruthy();
    expect(
      screen.getByText(/pieniądze punktu startu 1|punktu startu 2/),
    ).toBeTruthy();
    expect(field(/^Długość kariery/).getAttribute('aria-invalid')).toBe('true');
    expect(posts(calls)).toHaveLength(0);
    await expectNoA11yViolations(document.body);

    // Typing in a field takes its sentence away.
    await user.clear(field(/^Długość kariery/));
    await enter(user, field(/^Długość kariery/), '52');
    expect(field(/^Długość kariery/).getAttribute('aria-invalid')).toBe(
      'false',
    );
  });

  it('shows the problems the API found, by field and for a group', async () => {
    stub({
      [SAVE]: () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [
              { path: 'scoreWeights', message: 'too big' },
              { path: 'startingPoints.1.name', message: 'duplicate' },
              { path: 'something.else', message: 'odd' },
            ],
          },
          { status: 400 },
        ),
    });
    renderScreen(<SettingsPage />);
    await opened();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Zapisz jako nową wersję' }));

    expect(
      await screen.findByText(
        /najwyższy możliwy wynik jest większy niż 2\s147\s483\s647/,
      ),
    ).toBeTruthy();
    const second = screen.getByRole('group', { name: 'Punkt startu 2' });
    expect(
      within(second).getByText(/Nazwa jest nieprawidłowa albo powtarza się/),
    ).toBeTruthy();
    expect(screen.getByText('Ta wartość jest nieprawidłowa.')).toBeTruthy();
    expect(screen.getByText(/Pola do poprawy: 3\./)).toBeTruthy();
  });

  it('words the problems of the equipment levels the API found in Polish', async () => {
    stub({
      [SAVE]: () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [
              { path: 'settings.equipment.maxLevel', message: 'Too big.' },
              {
                path: 'settings.equipment.upgradePrices',
                message: 'Give one price.',
              },
              {
                path: 'settings.equipment.rollModifiers',
                message: 'Give one.',
              },
              {
                path: 'settings.startingPoints.0.equipment.microphone',
                message: 'Above the highest equipment level.',
              },
            ],
          },
          { status: 400 },
        ),
    });
    renderScreen(<SettingsPage />);
    await opened();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Zapisz jako nową wersję' }));

    expect(
      await screen.findByText('Najwyższy poziom sprzętu to liczba od 1 do 5.'),
    ).toBeTruthy();
    expect(screen.getByText(/Cen przejścia ma być o jedną mniej/)).toBeTruthy();
    expect(screen.getByText(/Modyfikatorów rzutu ma być tyle/)).toBeTruthy();
    expect(
      screen.getByText(/Poziom sprzętu w punkcie startu jest wyższy/),
    ).toBeTruthy();
    expect(screen.queryByText('Ta wartość jest nieprawidłowa.')).toBeNull();
  });

  it('says what went wrong when the save failed for another reason', async () => {
    stub({ [SAVE]: () => apiError(403, 'forbidden') });
    renderScreen(<SettingsPage />);
    await opened();

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Zapisz jako nową wersję' }));

    expect(
      await screen.findByText('Nie masz uprawnień do tej operacji.'),
    ).toBeTruthy();
  });

  it('puts an older version into the form and saves it as a new one', async () => {
    const calls = stub({
      [SAVE]: () => Response.json(versionOf(3, OLD, 'root'), { status: 201 }),
    });
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Wczytaj do formularza: wersja 1' }),
    );

    expect(
      await screen.findByText(/W formularzu są ustawienia z wersji 1/),
    ).toBeTruthy();
    expect((field(/^Długość kariery/) as HTMLInputElement).value).toBe('40');
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Ustawienia rozgrywki' }),
      );
    });

    await user.click(
      screen.getByRole('button', { name: 'Zapisz jako nową wersję' }),
    );

    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    expect(posts(calls)[0]?.body).toEqual({ basedOnVersion: 2, settings: OLD });
  });
});

// A form of seventy fields drawn again on every change: a slow CI machine needs more than the default 15 s.
describe('SettingsPage: every field', { timeout: 60_000 }, () => {
  /**
   * Changes fields with one change event each and saves; answers with the body sent.
   * The form has about seventy fields and is drawn again on every change, so a test
   * that changes them all would be too slow for a busy CI machine: they are shared
   * out over a few tests.
   */
  async function saveWith(change: (type: Typer, inFirst: Typer) => void) {
    const calls = stub({
      [SAVE]: () => Response.json(versionOf(3), { status: 201 }),
    });
    renderScreen(<SettingsPage />);
    await opened();
    const fieldsOf = (root: ParentNode) =>
      [...root.querySelectorAll('input')].map(
        (input) =>
          [
            (input.labels?.[0]?.textContent ?? '').replace(/[\s*]+$/, ''),
            input,
          ] as const,
      );
    const typer = (root: ParentNode): Typer => {
      const fields = fieldsOf(root);
      return (label, value) => {
        const found = fields.find(([text]) => text.startsWith(label));
        if (!found) throw new Error(`No field "${label}"`);
        fireEvent.change(found[1], { target: { value } });
      };
    };
    const first = [...document.querySelectorAll('fieldset')].find(
      (group) =>
        group.querySelector('legend')?.textContent === 'Punkt startu 1',
    );
    if (!first) throw new Error('No first starting point');
    change(typer(document), typer(first));

    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Zapisz jako nową wersję' }));
    await screen.findByText(/Zapisano jako wersję 3/);
    return posts(calls)[0]?.body;
  }

  type Typer = (label: string, value: string) => void;

  it('takes the numbers of the game', async () => {
    const body = await saveWith((type) => {
      type('Szansa na dodatkową sytuację', '30');
      type('Odklejka na starcie', '40');
      type('Przychód z jednej subskrypcji', '3');
      type('Koszty życia', '250');
      type('Bazowy wzrost subów, %', '4');
      type('Bazowy wzrost subów, co najmniej', '5');
      type('Szansa na ofertę sponsora', '60');
      type('Sponsor co ile tygodni', '5');
      type('Czas umowy ze sponsorem', '6');
      type('Ponowna oferta statusu', '9');
    });

    expect(body).toEqual({
      basedOnVersion: 2,
      settings: {
        ...SETTINGS,
        extraSituationChancePercent: 30,
        startingOdklejka: 40,
        incomePerSubscription: 3,
        livingCosts: 250,
        baseGrowthPercent: 4,
        baseGrowthMinimum: 5,
        sponsorChancePercent: 60,
        sponsorIntervalWeeks: 5,
        sponsorDurationWeeks: 6,
        statusOfferRetryWeeks: 9,
      },
    });
  });

  it('takes the equipment and the score weights', async () => {
    const body = await saveWith((type) => {
      type('Cena poziomu 2', '600');
      type('Modyfikator rzutu na poziomie 3', '-2');
      type('Punkty za subskrypcję', '11');
      type('Punkty za złotówkę', '2');
      type('Punkty za poziom sprzętu', '400');
      type('Punkty za przeżyty tydzień', '90');
    });

    expect(body).toEqual({
      basedOnVersion: 2,
      settings: {
        ...SETTINGS,
        equipment: {
          maxLevel: 5,
          upgradePrices: [600, 1500, 4000, 10000],
          rollModifiers: [0, 1, -2, 3, 4],
        },
        scoreWeights: {
          subscription: 11,
          money: 2,
          equipmentLevel: 400,
          week: 90,
        },
      },
    });
  });

  it('takes the fields of a starting point', async () => {
    const body = await saveWith((_, type) => {
      type('Identyfikator', 'garaz');
      type('Nazwa', 'Garaż');
      type('Pieniądze na starcie', '4000');
      type('Subskrypcje na starcie', '700');
      type('Mnożnik wyniku', '120');
      type('Mikrofon, poziom', '3');
      type('Kamera, poziom', '3');
      type('Komputer, poziom', '4');
      type('Monitor, poziom', '5');
    });

    expect(body).toEqual({
      basedOnVersion: 2,
      settings: {
        ...SETTINGS,
        startingPoints: [
          {
            id: 'garaz',
            name: 'Garaż',
            money: 4000,
            equipment: { microphone: 3, camera: 3, computer: 4, monitor: 5 },
            subscriptions: 700,
            scoreMultiplierPercent: 120,
          },
          SETTINGS.startingPoints[1],
        ],
      },
    });
  });
});

describe('SettingsPage: equipment and starting points', () => {
  it('follows the highest level with the prices and the modifiers', async () => {
    stub();
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    expect(screen.getAllByLabelText(/^Cena poziomu/)).toHaveLength(4);
    expect(screen.getAllByLabelText(/^Modyfikator rzutu/)).toHaveLength(5);

    await user.clear(field(/^Najwyższy poziom sprzętu/));
    await enter(user, field(/^Najwyższy poziom sprzętu/), '3');

    expect(screen.getAllByLabelText(/^Cena poziomu/)).toHaveLength(2);
    expect(screen.getAllByLabelText(/^Modyfikator rzutu/)).toHaveLength(3);
  });

  it('adds a starting point, asks for its id and name, and removes it again', async () => {
    const calls = stub();
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Dodaj punkt startu' }),
    );
    const added = screen.getByRole('group', { name: 'Punkt startu 3' });
    await user.click(
      screen.getByRole('button', { name: 'Zapisz jako nową wersję' }),
    );

    expect(within(added).getByText('Wpisz identyfikator.')).toBeTruthy();
    expect(within(added).getByText('Wpisz nazwę.')).toBeTruthy();
    expect(posts(calls)).toHaveLength(0);

    await user.click(
      screen.getByRole('button', { name: 'Usuń punkt startu 3' }),
    );
    expect(screen.queryByRole('group', { name: 'Punkt startu 3' })).toBeNull();
  });

  it('keeps one starting point, as the game needs at least one', async () => {
    stub();
    renderScreen(<SettingsPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Usuń punkt startu 2' }),
    );

    expect(
      (
        screen.getByRole('button', {
          name: 'Usuń punkt startu 1',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
});
