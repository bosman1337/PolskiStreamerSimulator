import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { enter, renderScreen } from '../test/render-screen';
import { OTHER } from '../test/settings';
import { OtherSection } from './OtherSection';

const GET = 'GET /api/admin/settings/other';
const PUT = 'PUT /api/admin/settings/other';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(extra: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/admin/auth/me': () =>
      Response.json({
        login: 'root',
        role: 'superadmin',
        mustChangePassword: false,
      }),
    [GET]: () => Response.json(OTHER),
    ...extra,
  });
}

const puts = (calls: { key: string; body: unknown }[]) =>
  calls.filter(({ key }) => key === PUT);

async function opened() {
  return screen.findByLabelText(/^Adres linku/);
}

const field = (label: RegExp) => screen.getByLabelText(label);
const save = () => screen.getByRole('button', { name: 'Zapisz ustawienia' });

describe('OtherSection', () => {
  it('shows the settings and who changed them last', async () => {
    stub();
    renderScreen(<OtherSection />);
    await opened();

    expect(screen.getByText(/Ostatnia zmiana:.*system/)).toBeTruthy();
    expect((field(/^Adres linku/) as HTMLInputElement).value).toBe('');
    expect((field(/^Wpisów w tabeli rankingu/) as HTMLInputElement).value).toBe(
      '100',
    );
    expect(screen.getByRole('group', { name: 'Próg 2' })).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('says so when they did not load and loads them again', async () => {
    let failing = true;
    stub({
      [GET]: () =>
        failing ? apiError(500, 'server_error') : Response.json(OTHER),
    });
    renderScreen(<OtherSection />);

    expect(await screen.findByRole('alert')).toBeTruthy();
    failing = false;
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await opened()).toBeTruthy();
  });

  it('saves the values at once and shows the new author', async () => {
    let current = OTHER;
    const calls = stub({
      [GET]: () => Response.json(current),
      [PUT]: ({ body }) => {
        current = {
          settings: body as typeof OTHER.settings,
          updatedAt: '2026-12-13T09:00:00Z',
          updatedBy: 'root',
        };
        return Response.json(current);
      },
    });
    renderScreen(<OtherSection />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await enter(user, field(/^Adres linku/), ' https://buymeacoffee.com/pss ');
    await user.clear(field(/^Wpisów w tabeli rankingu/));
    await enter(user, field(/^Wpisów w tabeli rankingu/), '50');
    await user.clear(field(/^Najkrótsza ksywka/));
    await enter(user, field(/^Najkrótsza ksywka/), '4');
    await user.clear(field(/^Najdłuższa ksywka/));
    await enter(user, field(/^Najdłuższa ksywka/), '24');
    await user.clear(field(/^Porzucona kariera/));
    await enter(user, field(/^Porzucona kariera/), '14');
    await user.click(save());

    expect(
      await screen.findByText(/Zapisano. Zmiana działa od razu/),
    ).toBeTruthy();
    expect(puts(calls)[0]?.body).toEqual({
      ...OTHER.settings,
      supportLink: 'https://buymeacoffee.com/pss',
      rankingSize: 50,
      nicknameMinLength: 4,
      nicknameMaxLength: 24,
      abandonedCareerDays: 14,
    });
    expect(await screen.findByText(/Ostatnia zmiana:.*root/)).toBeTruthy();
  });

  it('sends an empty link as null', async () => {
    const calls = stub({
      [PUT]: () => Response.json(OTHER),
    });
    renderScreen(<OtherSection />);
    await opened();

    await userEvent.setup({ delay: null }).click(save());

    await screen.findByText(/Zapisano/);
    expect(puts(calls)[0]?.body).toEqual(OTHER.settings);
  });

  it('checks the form before it sends anything', async () => {
    const calls = stub();
    renderScreen(<OtherSection />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await enter(user, field(/^Adres linku/), 'http://example.com');
    await user.clear(field(/^Najkrótsza ksywka/));
    await enter(user, field(/^Najkrótsza ksywka/), '30');
    await user.clear(field(/^Wpisów w tabeli rankingu/));
    await enter(user, field(/^Wpisów w tabeli rankingu/), '1001');

    await user.click(save());

    expect(await screen.findByText(/Pola do poprawy: 3\./)).toBeTruthy();
    expect(screen.getByText(/zaczynający się od https:\/\//)).toBeTruthy();
    expect(screen.getByText(/od 1 do 1000/)).toBeTruthy();
    expect(puts(calls)).toHaveLength(0);
    await expectNoA11yViolations(document.body);
  });

  it('refuses a link that is not https, only whitespace-free text or too long', async () => {
    stub();
    renderScreen(<OtherSection />);
    await opened();
    const user = userEvent.setup({ delay: null });

    for (const link of [
      'https://a.pl/\tb',
      'javascript:alert(1)',
      'https://',
      'tekst',
      `https://a.pl/${'x'.repeat(500)}`,
    ]) {
      await user.clear(field(/^Adres linku/));
      await enter(user, field(/^Adres linku/), link);
      await user.click(save());
      expect(
        await screen.findByText(/Jedno pole wymaga poprawy/),
        link,
      ).toBeTruthy();
    }
  });

  it('adds a threshold, asks for its id and name, and removes it again', async () => {
    const calls = stub();
    renderScreen(<OtherSection />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(screen.getByRole('button', { name: 'Dodaj próg' }));
    const added = screen.getByRole('group', { name: 'Próg 3' });
    await user.click(save());

    expect(within(added).getByText('Wpisz identyfikator.')).toBeTruthy();
    expect(within(added).getByText('Wpisz nazwę.')).toBeTruthy();
    expect(puts(calls)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Usuń próg 3' }));
    expect(screen.queryByRole('group', { name: 'Próg 3' })).toBeNull();
  });

  it('refuses a repeated id, name or a threshold out of range', async () => {
    stub();
    renderScreen(<OtherSection />);
    await opened();
    const user = userEvent.setup({ delay: null });
    const second = screen.getByRole('group', { name: 'Próg 2' });
    await user.clear(within(second).getByLabelText(/^Identyfikator/));
    await enter(user, within(second).getByLabelText(/^Identyfikator/), 'easy');
    await user.clear(within(second).getByLabelText(/^Nazwa/));
    await enter(user, within(second).getByLabelText(/^Nazwa/), 'ŁATWY');
    await user.clear(within(second).getByLabelText(/^Próg rzutu/));
    await enter(user, within(second).getByLabelText(/^Próg rzutu/), '31');

    await user.click(save());

    expect(
      await within(second).findByText(/identyfikator już jest/),
    ).toBeTruthy();
    expect(within(second).getByText(/nazwa już jest/)).toBeTruthy();
    expect(within(second).getAllByText(/od 1 do 30/).length).toBeGreaterThan(0);
  });

  it('explains a conflict with the nickname phrases (409)', async () => {
    stub({ [PUT]: () => apiError(409, 'conflict') });
    renderScreen(<OtherSection />);
    await opened();

    await userEvent.setup({ delay: null }).click(save());

    expect(
      await screen.findByText(/Limity ksywek nie pasują do fraz ksywek/),
    ).toBeTruthy();
  });

  it('shows the problems the API found, by field', async () => {
    stub({
      [PUT]: () =>
        Response.json(
          {
            statusCode: 400,
            error: 'validation_failed',
            message: 'x',
            details: [
              { path: 'nicknameMaxLength', message: 'bad' },
              { path: 'thresholdPresets.1.name', message: 'dup' },
            ],
          },
          { status: 400 },
        ),
    });
    renderScreen(<OtherSection />);
    await opened();

    await userEvent.setup({ delay: null }).click(save());

    expect(
      await screen.findByText(/Najdłuższa ksywka ma mieć od 3 do 40/),
    ).toBeTruthy();
    const second = screen.getByRole('group', { name: 'Próg 2' });
    expect(within(second).getByText(/powtarza się w innym progu/)).toBeTruthy();
  });

  it('sends one save for a double click', async () => {
    let release: () => void = () => undefined;
    const calls = stub({
      [PUT]: () =>
        new Promise<Response>((resolve) => {
          release = () => resolve(Response.json(OTHER));
        }) as unknown as Response,
    });
    renderScreen(<OtherSection />);
    await opened();

    await userEvent.setup({ delay: null }).dblClick(save());
    release();

    await screen.findByText(/Zapisano/);
    expect(puts(calls)).toHaveLength(1);
  });
});
