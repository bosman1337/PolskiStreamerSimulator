import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { renderRoute } from '../test/render-screen';
import { RankingEntryPage } from './RankingEntryPage';

const ENTRY_URL = 'GET /api/admin/ranking/entries/e1';
const LINE = { value: 10, weight: 2, points: 20 };
const STATS = {
  money: 1500,
  subscriptions: 4200,
  odklejka: 35,
  equipment: { microphone: 2, camera: 1, computer: 3, monitor: 1 },
};
const ENTRY = {
  id: 'e1',
  careerId: 'c1',
  nick: 'KrólKebaba',
  settingsVersion: 3,
  startingPointId: 'hard',
  score: {
    subscriptions: LINE,
    money: { value: 1500, weight: 1, points: 1500 },
    equipment: LINE,
    weeks: LINE,
    sum: 1560,
    multiplierPercent: 120,
    total: 1872,
  },
  finalStats: STATS,
  endReason: 'completed',
  weeksSurvived: 52,
  createdAt: '2026-12-01T10:00:00Z',
  removal: null,
  place: 2,
  startingPoint: { id: 'hard', name: 'Laptop u rodziców' },
  nickMasked: false,
};
const CHOICE = {
  kind: 'choice',
  stepNumber: 1,
  week: 1,
  situation: { id: 's1', title: 'Hejter w czacie' },
  createdAt: '2026-12-01T09:00:00Z',
  outcome: {
    kind: 'outcome',
    choice: { id: 'c1', label: 'Banuję go' },
    check: {
      situationType: 'chatHandling',
      item: 'monitor',
      threshold: 12,
      modifier: -1,
      roll: 15,
      total: 14,
      tier: 'success',
    },
    text: 'Czat bije brawo.',
    cost: 50,
    effects: [
      { kind: 'subscriptions', amount: 20 },
      { kind: 'grantStatus', statusId: 'st1', statusName: 'Moderator' },
      { kind: 'growth', percent: 10, weeks: null },
      { kind: 'weeklyPayment', amount: -100, weeks: 3 },
    ],
    before: STATS,
    after: { ...STATS, subscriptions: 4220 },
    ending: 'endedByOutcome',
    chat: [{ author: 'Sebix', text: 'GG' }],
  },
};
const SPONSOR = {
  kind: 'sponsorAnswer',
  week: 1,
  accepted: false,
  sponsor: { id: 'sp1', name: 'Kebab King' },
  createdAt: '2026-12-01T09:30:00Z',
};
const PURCHASE = {
  kind: 'purchase',
  week: 2,
  item: 'computer',
  level: 3,
  cost: 800,
  createdAt: '2026-12-01T09:40:00Z',
};
const CAREER = {
  revision: 40,
  nickname: 'KrólKebaba',
  gender: 'male',
  startingPoint: { id: 'hard', name: 'Laptop u rodziców' },
  settingsVersion: 3,
  careerLengthWeeks: 52,
  week: 52,
  maxEquipmentLevel: 5,
  stats: STATS,
  activeEffects: [],
  statuses: [
    {
      id: 'st1',
      name: 'Moderator',
      description: 'x',
      effects: [{ kind: 'growth', percent: 10, weeks: null }],
    },
    { id: 'st2', name: 'Pusty', description: 'x', effects: [] },
  ],
  activeSponsor: { sponsorId: 'sp1', name: 'Kebab King', weeksLeft: 2 },
  step: {
    kind: 'summary',
    endReason: 'completed',
    endingText: 'Dotrwałeś do końca.',
    lastSettlement: null,
    weeksSurvived: 52,
    score: ENTRY.score,
    ranking: { submitted: false },
  },
};
const DETAIL = {
  entry: ENTRY,
  career: CAREER,
  timeline: [CHOICE, SPONSOR, PURCHASE],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(
  extra: Parameters<typeof stubApi>[0] = {},
  detail: object = DETAIL,
) {
  const calls = stubApi({ [ENTRY_URL]: () => Response.json(detail), ...extra });
  renderRoute(<RankingEntryPage />, '/ranking/:id', '/ranking/e1');
  return calls;
}

describe('RankingEntryPage', () => {
  it('shows the entry, its score line by line, the career and what the player did', async () => {
    open();

    expect(
      await screen.findByRole('heading', { name: 'Wpis: KrólKebaba' }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Miejsce 2 w tabeli wersji ustawień 3/),
    ).toBeTruthy();
    const score = screen.getByRole('table', { name: 'Wynik linia po linii' });
    expect(within(score).getByText('Suma punktów')).toBeTruthy();
    expect(within(score).getByText('120%')).toBeTruthy();
    expect(within(score).getAllByText(/1\s?872/).length).toBeGreaterThan(0);
    const career = screen.getByRole('list', { name: 'Kariera' });
    expect(within(career).getByText('Laptop u rodziców')).toBeTruthy();
    expect(within(career).getByText(/ukończona, tydzień 52 z 52/)).toBeTruthy();
    expect(
      within(career).getByText(/kasa 1\s?500 zł, suby 4\s?200/),
    ).toBeTruthy();
    expect(within(career).getByText(/Moderator \(wzrost subów/)).toBeTruthy();
    expect(within(career).getByText(/Pusty \(bez efektów\)/)).toBeTruthy();
    expect(within(career).getByText('Kebab King, zostało 2 tyg.')).toBeTruthy();
    expect(within(career).getByText('Dotrwałeś do końca.')).toBeTruthy();
    await expectNoA11yViolations(document.body);
  });

  it('writes the timeline by week: the roll, the outcome, the sponsor and the purchase', async () => {
    open();
    await screen.findByRole('heading', { name: 'Wpis: KrólKebaba' });

    const week1 = screen.getByRole('region', { name: 'Tydzień 1' });
    expect(within(week1).getByText(/2 zdarzenia/)).toBeTruthy();
    expect(
      within(week1).getByText(
        /Wybór 1: „Banuję go” w sytuacji „Hejter w czacie”/,
      ),
    ).toBeTruthy();
    expect(
      within(week1).getByText(
        /rzut 15 \u2212 1 = 14 przeciw 12: sukces \(Obsługa czatu, monitor\), koszt 50 zł/,
      ),
    ).toBeTruthy();
    expect(within(week1).getByText('Czat bije brawo.')).toBeTruthy();
    expect(within(week1).getByText(/status „Moderator”/)).toBeTruthy();
    expect(within(week1).getByText(/do końca kariery/)).toBeTruthy();
    expect(within(week1).getByText(/przez 3 tygodnie/)).toBeTruthy();
    expect(within(week1).getByText('Kariera kończy się tutaj.')).toBeTruthy();
    expect(within(week1).getByText(/Czat: Sebix: GG/)).toBeTruthy();
    expect(
      within(week1).getByText('Sponsor „Kebab King”: odrzucona oferta'),
    ).toBeTruthy();
    expect(
      within(screen.getByRole('region', { name: 'Tydzień 2' })).getByText(
        'Zakup: komputer na poziom 3 za 800 zł',
      ),
    ).toBeTruthy();
  });

  it('says so when there is no choice on record, and writes a choice without a roll', async () => {
    const noRoll = {
      ...CHOICE,
      outcome: {
        ...CHOICE.outcome,
        check: null,
        cost: 0,
        effects: [],
        chat: [],
        ending: null,
      },
    };
    open({}, { ...DETAIL, timeline: [noRoll] });

    expect(await screen.findByText(/bez rzutu/)).toBeTruthy();
    expect(screen.getByText(/Skutki: bez zmian/)).toBeTruthy();
    cleanup();
    open({}, { ...DETAIL, timeline: [] });
    expect(
      await screen.findByText('Brak zapisanych decyzji gracza.'),
    ).toBeTruthy();
  });

  it('removes the entry after a question and shows it as removed', async () => {
    let removed = false;
    const calls = open({
      [ENTRY_URL]: () =>
        Response.json(
          removed
            ? {
                ...DETAIL,
                entry: {
                  ...ENTRY,
                  place: null,
                  removal: { at: '2026-12-02T08:30:00Z', by: 'ala' },
                },
              }
            : DETAIL,
        ),
      'DELETE /api/admin/ranking/entries/e1': () => {
        removed = true;
        return new Response(null, { status: 204 });
      },
    });
    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole('button', { name: 'Usuń wpis' }));

    const dialog = screen.getByRole('dialog', {
      name: /Usunąć wpis „KrólKebaba”/,
    });
    expect(calls.some((call) => call.key.startsWith('DELETE'))).toBe(false);
    await user.click(within(dialog).getByRole('button', { name: 'Usuń wpis' }));

    expect(
      await screen.findByText(/Wpis „KrólKebaba” został usunięty z rankingu/),
    ).toBeTruthy();
    expect(await screen.findByText(/Usunięty przez ala/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Przywróć wpis' })).toBeTruthy();
  });

  it('brings a removed entry back', async () => {
    const REMOVED = {
      ...DETAIL,
      entry: {
        ...ENTRY,
        place: null,
        removal: { at: '2026-12-02T08:30:00Z', by: 'ala' },
      },
    };
    let restored = false;
    open({
      [ENTRY_URL]: () => Response.json(restored ? DETAIL : REMOVED),
      'POST /api/admin/ranking/entries/e1/restore': () => {
        restored = true;
        return Response.json(ENTRY);
      },
    });
    const user = userEvent.setup({ delay: null });

    await user.click(
      await screen.findByRole('button', { name: 'Przywróć wpis' }),
    );

    expect(
      await screen.findByText(/Wpis „KrólKebaba” wrócił do rankingu/),
    ).toBeTruthy();
    expect(await screen.findByText(/Miejsce 2 w tabeli/)).toBeTruthy();
  });

  it('says what happened when the removal or the restore fails', async () => {
    open({
      'DELETE /api/admin/ranking/entries/e1': () => apiError(403, 'forbidden'),
    });
    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole('button', { name: 'Usuń wpis' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Usuń wpis',
      }),
    );

    expect(
      await screen.findByText('Nie masz uprawnień do tej operacji.'),
    ).toBeTruthy();
  });

  it('loads the entry again when the removal finds it gone (404)', async () => {
    const calls = open({
      'DELETE /api/admin/ranking/entries/e1': () => apiError(404, 'not_found'),
    });
    const user = userEvent.setup({ delay: null });
    await user.click(await screen.findByRole('button', { name: 'Usuń wpis' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Usuń wpis',
      }),
    );

    await screen.findByRole('heading', { name: 'Wpis: KrólKebaba' });
    expect(
      calls.filter((call) => call.key === ENTRY_URL).length,
    ).toBeGreaterThan(1);
  });

  it('says there is no such entry (404) and leads back to the list', async () => {
    open({ [ENTRY_URL]: () => apiError(404, 'not_found') });

    expect(
      await screen.findByText('Nie ma takiego wpisu rankingu.'),
    ).toBeTruthy();
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('link', { name: 'Wróć do listy' }));

    expect(await screen.findByText('Lista rankingu')).toBeTruthy();
  });

  it('says why it could not load, and tries again', async () => {
    let first = true;
    open({
      [ENTRY_URL]: () => {
        if (first) {
          first = false;
          return apiError(500, 'server_error');
        }
        return Response.json(DETAIL);
      },
    });

    expect((await screen.findByRole('alert')).textContent).toContain(
      'po stronie serwera',
    );
    await userEvent
      .setup({ delay: null })
      .click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(
      await screen.findByRole('heading', { name: 'Wpis: KrólKebaba' }),
    ).toBeTruthy();
  });
});
