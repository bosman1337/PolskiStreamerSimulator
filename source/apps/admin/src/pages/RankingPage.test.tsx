import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { enter, renderScreen } from '../test/render-screen';
import { RankingPage } from './RankingPage';

const LINE = { value: 1, weight: 1, points: 1 };
const SCORE = {
  subscriptions: LINE,
  money: LINE,
  equipment: LINE,
  weeks: LINE,
  sum: 4,
  multiplierPercent: 100,
  total: 123456,
};
const STATS = {
  subscriptions: 1,
  money: 1,
  equipment: { microphone: 1, camera: 1, computer: 1, monitor: 1 },
};
function entry(id: string, nick: string, extra: object = {}) {
  return {
    id,
    careerId: `c-${id}`,
    nick,
    settingsVersion: 3,
    startingPointId: 'hard',
    score: SCORE,
    finalStats: STATS,
    endReason: 'completed',
    weeksSurvived: 52,
    createdAt: '2026-12-01T10:00:00Z',
    removal: null,
    place: 1,
    startingPoint: { id: 'hard', name: 'Laptop u rodziców' },
    nickMasked: false,
    ...extra,
  };
}
const FIRST = entry('e1', 'KrólKebaba');
const SECOND = entry('e2', 'Kabanos77', { place: 2, nickMasked: true });
const REMOVED = entry('e3', 'Oszust', {
  place: null,
  endReason: 'bankruptcy',
  removal: { at: '2026-12-02T08:30:00Z', by: 'ala' },
});

function page(items: object[], extra: object = {}) {
  return {
    settingsVersion: 3,
    current: true,
    versions: [3, 2],
    items,
    total: items.length,
    page: 1,
    pageSize: 50,
    ...extra,
  };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stub(
  list: (url: string) => Response,
  extra: Parameters<typeof stubApi>[0] = {},
) {
  const urls: string[] = [];
  const calls = stubApi({
    ...extra,
  });
  // The list has a query string, so it is answered by prefix.
  const base = globalThis.fetch;
  vi.stubGlobal('fetch', ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (
      (init?.method ?? 'GET') === 'GET' &&
      url.startsWith('/api/admin/ranking/entries')
    ) {
      urls.push(url);
      return Promise.resolve(list(url));
    }
    return base(input, init);
  }) as typeof fetch);
  return { calls, urls };
}

const opened = () => screen.findByRole('table', { name: 'Wpisy rankingu' });

describe('RankingPage: the list', () => {
  it('lists the entries with the place, the removal and the masked nick', async () => {
    stub(() => Response.json(page([FIRST, SECOND, REMOVED])));
    renderScreen(<RankingPage />);
    const table = await opened();

    expect(screen.getByRole('heading', { name: 'Ranking' })).toBeTruthy();
    const first = within(table).getByRole('row', { name: /KrólKebaba/ });
    expect(within(first).getByText('1')).toBeTruthy();
    expect(within(first).getByText(/123\s456/)).toBeTruthy();
    expect(within(first).getByText('Laptop u rodziców')).toBeTruthy();
    expect(within(first).getByText('ukończona')).toBeTruthy();
    expect(
      within(within(table).getByRole('row', { name: /Kabanos77/ })).getByText(
        'zakazane słowo',
      ),
    ).toBeTruthy();
    const removed = within(table).getByRole('row', { name: /Oszust/ });
    expect(within(removed).getByText(/usunięty przez ala/)).toBeTruthy();
    expect(within(removed).getByText('bankructwo')).toBeTruthy();
    expect(
      within(removed).getByRole('button', { name: 'Przywróć wpis Oszust' }),
    ).toBeTruthy();
    expect(screen.getByText(/Razem: 3\. Strona 1 z 1\./)).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('says so when nothing matches', async () => {
    stub(() => Response.json(page([])));
    renderScreen(<RankingPage />);

    expect(
      await screen.findByText('Żaden wpis nie pasuje do tych ustawień.'),
    ).toBeTruthy();
  });

  it('says why it could not load, and tries again', async () => {
    let first = true;
    stub(() => {
      if (first) {
        first = false;
        return apiError(500, 'server_error');
      }
      return Response.json(page([FIRST]));
    });
    renderScreen(<RankingPage />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'po stronie serwera',
    );
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    await opened();
  });

  it('asks the API for the table, the search, the state, the order and the page', async () => {
    const { urls } = stub((url) => {
      const full = url.includes('page=2');
      return Response.json(
        page([FIRST], { total: 120, page: full ? 2 : 1, versions: [3, 2] }),
      );
    });
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    expect(urls).toEqual(['/api/admin/ranking/entries']);

    await user.click(screen.getByRole('button', { name: 'Następna strona' }));
    await waitFor(() => expect(urls.at(-1)).toBe(`${urls[0]}?page=2`));
    await screen.findByText(/Strona 2 z 3\./);
    await user.click(screen.getByRole('button', { name: 'Poprzednia strona' }));

    await enter(user, screen.getByLabelText('Szukaj nicku'), '  kebab ');
    await user.click(screen.getByRole('button', { name: 'Szukaj' }));
    await waitFor(() => expect(urls.at(-1)).toContain('nick=kebab'));

    await user.click(screen.getByRole('combobox', { name: 'Stan' }));
    await user.click(screen.getByRole('option', { name: 'Usunięte' }));
    await waitFor(() => expect(urls.at(-1)).toContain('state=removed'));

    await user.click(screen.getByRole('combobox', { name: 'Kolejność' }));
    await user.click(screen.getByRole('option', { name: 'Najnowsze' }));
    await waitFor(() => expect(urls.at(-1)).toContain('sort=newest'));

    await user.click(screen.getByRole('combobox', { name: 'Tabela' }));
    await user.click(
      screen.getByRole('option', { name: 'Archiwum, wersja ustawień 2' }),
    );
    await waitFor(() => expect(urls.at(-1)).toContain('settingsVersion=2'));
    // A choice of the filter starts from the first page again.
    expect(urls.at(-1)).not.toContain('page=');
  });

  it('goes back to the current table when the archive is gone', async () => {
    const { urls } = stub((url) =>
      url.includes('settingsVersion=2')
        ? apiError(404, 'not_found')
        : Response.json(page([FIRST])),
    );
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('combobox', { name: 'Tabela' }));
    await user.click(
      screen.getByRole('option', { name: 'Archiwum, wersja ustawień 2' }),
    );

    expect(
      await screen.findByText('Tej tabeli nie ma już w rankingu.'),
    ).toBeTruthy();
    await user.click(
      screen.getByRole('button', { name: 'Pokaż aktualną tabelę' }),
    );

    await opened();
    expect(urls.at(-1)).toBe('/api/admin/ranking/entries');
  });

  it('says a page past the last one is empty', async () => {
    stub(() => Response.json(page([], { total: 51, page: 2 })));
    renderScreen(<RankingPage />);

    expect(await screen.findByText(/Ta strona jest już pusta/)).toBeTruthy();
    expect(
      (
        screen.getByRole('button', {
          name: 'Następna strona',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });
});

describe('RankingPage: removing and restoring', () => {
  it('asks first, removes, says so and loads the list again', async () => {
    const { urls, calls } = stub(() => Response.json(page([FIRST, SECOND])), {
      'DELETE /api/admin/ranking/entries/e2': () =>
        new Response(null, { status: 204 }),
    });
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Usuń wpis Kabanos77' }),
    );

    const dialog = screen.getByRole('dialog', {
      name: /Usunąć wpis „Kabanos77” z rankingu/,
    });
    expect(within(dialog).getByText(/awansują o jedno miejsce/)).toBeTruthy();
    expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(false);
    await expectNoA11yViolations(document.body);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń wpis' }));

    expect(
      await screen.findByText(/Wpis „Kabanos77” został usunięty z rankingu/),
    ).toBeTruthy();
    expect(urls).toHaveLength(2);
  });

  it('does nothing when the question is cancelled', async () => {
    const { calls } = stub(() => Response.json(page([FIRST])));
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Usuń wpis KrólKebaba' }),
    );

    await user.click(screen.getByRole('button', { name: 'Anuluj' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(false);
  });

  it.each([
    [404, 'not_found', /Tego wpisu już nie ma/],
    [403, 'forbidden', /Nie masz uprawnień/],
  ])('says what happened to a removal on %i', async (status, error, text) => {
    stub(() => Response.json(page([FIRST])), {
      'DELETE /api/admin/ranking/entries/e1': () => apiError(status, error),
    });
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });
    await user.click(
      screen.getByRole('button', { name: 'Usuń wpis KrólKebaba' }),
    );

    await user.click(screen.getByRole('button', { name: 'Usuń wpis' }));

    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('brings an entry back, without asking', async () => {
    const { urls, calls } = stub(() => Response.json(page([REMOVED])), {
      'POST /api/admin/ranking/entries/e3/restore': () =>
        Response.json({ ...REMOVED, removal: null, place: 4 }),
    });
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Przywróć wpis Oszust' }),
    );

    expect(
      await screen.findByText(/Wpis „Oszust” wrócił do rankingu/),
    ).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.some((call) => call.key.startsWith('POST'))).toBe(true);
    expect(urls).toHaveLength(2);
  });

  it('puts the focus on the "Przywróć" button of the row after a removal', async () => {
    let removed = false;
    stub(
      () =>
        Response.json(
          page([
            FIRST,
            removed
              ? {
                  ...SECOND,
                  place: null,
                  removal: { at: '2026-12-02T08:30:00Z', by: 'ala' },
                }
              : SECOND,
          ]),
        ),
      {
        'DELETE /api/admin/ranking/entries/e2': () => {
          removed = true;
          return new Response(null, { status: 204 });
        },
      },
    );
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Usuń wpis Kabanos77' }),
    );
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Usuń wpis',
      }),
    );

    expect(
      await screen.findByText(/Wpis „Kabanos77” został usunięty z rankingu/),
    ).toBeTruthy();
    const restore = await screen.findByRole('button', {
      name: 'Przywróć wpis Kabanos77',
    });
    expect(document.activeElement).toBe(restore);
  });

  it('puts the focus on the "Usuń" button of the row after a restore', async () => {
    let restored = false;
    stub(
      () =>
        Response.json(
          page([
            FIRST,
            restored ? { ...REMOVED, removal: null, place: 4 } : REMOVED,
          ]),
        ),
      {
        'POST /api/admin/ranking/entries/e3/restore': () => {
          restored = true;
          return Response.json({ ...REMOVED, removal: null, place: 4 });
        },
      },
    );
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Przywróć wpis Oszust' }),
    );

    expect(
      await screen.findByText(/Wpis „Oszust” wrócił do rankingu/),
    ).toBeTruthy();
    const remove = await screen.findByRole('button', {
      name: 'Usuń wpis Oszust',
    });
    expect(document.activeElement).toBe(remove);
  });

  it('puts the focus on the heading when the removed row leaves the list', async () => {
    let removed = false;
    stub(() => Response.json(page(removed ? [FIRST] : [FIRST, SECOND])), {
      'DELETE /api/admin/ranking/entries/e2': () => {
        removed = true;
        return new Response(null, { status: 204 });
      },
    });
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Usuń wpis Kabanos77' }),
    );
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Usuń wpis',
      }),
    );

    expect(
      await screen.findByText(/Wpis „Kabanos77” został usunięty z rankingu/),
    ).toBeTruthy();
    // The list loads again without the removed row; then the focus goes to the heading.
    await screen.findByText(/Razem: 1\./);
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Ranking' }),
      ),
    );
  });

  it.each([
    [404, 'not_found', /Tego wpisu już nie ma/],
    [500, 'server_error', /po stronie serwera/],
  ])('says what happened to a restore on %i', async (status, error, text) => {
    stub(() => Response.json(page([REMOVED])), {
      'POST /api/admin/ranking/entries/e3/restore': () =>
        apiError(status, error),
    });
    renderScreen(<RankingPage />);
    await opened();
    const user = userEvent.setup({ delay: null });

    await user.click(
      screen.getByRole('button', { name: 'Przywróć wpis Oszust' }),
    );

    expect(await screen.findByText(text)).toBeTruthy();
  });
});
