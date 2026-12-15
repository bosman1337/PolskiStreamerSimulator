import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiError, stubApi } from '../test/api-stub';
import { expectNoA11yViolations } from '../test/axe';
import { ME, renderScreen } from '../test/render-screen';
import { DashboardPage } from './DashboardPage';

const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
const situation = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  title: `Sytuacja ${id}`,
  enabled: true,
  odklejka: { from: 0, to: 100 },
  weeks: null,
  requiredStatusId: null,
  priority: false,
  hidden: false,
  updatedByLogin: null,
  ...STAMP,
  ...over,
});
const sponsor = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  name: `Sponsor ${id}`,
  description: '',
  odklejka: { from: 0, to: 100 },
  effects: [],
  hidden: false,
  updatedByLogin: null,
  ...STAMP,
  ...over,
});
const message = (id: string, from: number, to: number) => ({
  id,
  text: 'Siema',
  odklejka: { from, to },
  moment: 'any',
  updatedByLogin: null,
});

const lists = (items: unknown[]) => () => Response.json({ items });
const OK = {
  'GET /api/admin/auth/me': ME,
  'GET /api/health': () =>
    Response.json({ status: 'ok', version: '1.2.3', database: 'up' }),
  'GET /api/admin/situations': lists([
    situation('a'),
    situation('b', { odklejka: { from: 0, to: 49 } }),
    situation('c', { enabled: false }),
    situation('d', { hidden: true }),
    situation('e', { requiredStatusId: 's1' }),
  ]),
  'GET /api/admin/statuses': lists([
    { id: 's1', name: 'Zbanowany', hidden: false },
    { id: 's2', name: 'Stary', hidden: true },
  ]),
  'GET /api/admin/sponsors': lists([
    sponsor('p1', { odklejka: { from: 20, to: 100 } }),
    sponsor('p2', { hidden: true }),
  ]),
  'GET /api/admin/nickname-phrases': lists([
    { id: 'n1', text: 'Mega', kind: 'beginning', maskedWords: [] },
  ]),
  'GET /api/admin/chat-messages': lists([
    message('m1', 0, 49),
    message('m2', 0, 100),
    message('m3', 0, 100),
  ]),
  'GET /api/admin/masked-words': lists([]),
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The card of one kind of content, found by the link that names it. */
const card = async (name: string) => {
  const link = await screen.findByRole('link', { name });
  const item = link.closest('li');
  if (!item) throw new Error(`No card for ${name}`);
  return within(item);
};

describe('the dashboard counts', () => {
  it('shows how many items of each kind there are, hidden ones counted apart', async () => {
    stubApi(OK);
    renderScreen(<DashboardPage />);

    const situations = await card('Sytuacje');
    expect(await situations.findByText('5')).toBeTruthy();
    expect(situations.getByText('w tym ukrytych: 1')).toBeTruthy();
    expect(situations.getByText('wyłączonych: 1')).toBeTruthy();
    const statuses = await card('Statusy');
    expect(await statuses.findByText('2')).toBeTruthy();
    expect(statuses.getByText('w tym ukrytych: 1')).toBeTruthy();
    const sponsors = await card('Sponsorzy');
    expect(await sponsors.findByText('2')).toBeTruthy();
    expect(sponsors.getByText('w tym ukrytych: 1')).toBeTruthy();
    expect(await (await card('Frazy do ksywek')).findByText('1')).toBeTruthy();
    expect(await (await card('Wiadomości czatu')).findByText('3')).toBeTruthy();
    // An empty list is a zero, not a gap in the layout.
    expect(await (await card('Zakazane słowa')).findByText('0')).toBeTruthy();
  });

  it('links each card to the screen of that content', async () => {
    stubApi(OK);
    renderScreen(<DashboardPage />);

    expect(
      (await screen.findByRole('link', { name: 'Sponsorzy' })).getAttribute(
        'href',
      ),
    ).toBe('/sponsorzy');
  });

  it('says it is loading while a list has not come', async () => {
    stubApi({
      ...OK,
      'GET /api/admin/statuses': () =>
        new Promise<Response>(() => undefined) as never,
    });
    renderScreen(<DashboardPage />);

    const statuses = await card('Statusy');
    expect(statuses.getByRole('status').textContent).toContain('Ładowanie');
  });
});

describe('the coverage of the odklejka scale', () => {
  it('counts situations, sponsors and chat messages in each ten, at the worst point', async () => {
    stubApi(OK);
    renderScreen(<DashboardPage />);

    const table = await screen.findByRole('table', {
      name: 'Pokrycie skali odklejki',
    });
    const cells = (label: string) =>
      within(within(table).getByRole('row', { name: new RegExp(`^${label}`) }))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    await screen.findByText(/Pola bez żadnej pozycji/);

    // Situations: "a" (whole scale) plus "b" (up to 49); sponsors: "p1" from 20; chat: m1 to 49 + two of the whole scale.
    expect(cells('0–9')).toEqual(['2 (mało)', '0 (brak)', '3']);
    expect(cells('20–29')).toEqual(['2 (mało)', '1', '3']);
    expect(cells('50–59')).toEqual(['1 (mało)', '1', '2']);
    expect(cells('90–100')).toEqual(['1 (mało)', '1', '2']);
  });

  it('warns about the fields with nothing in them and calls the ones with five or fewer "low"', async () => {
    stubApi(OK);
    renderScreen(<DashboardPage />);

    expect(
      await screen.findByText(/Pola bez żadnej pozycji: 2\./),
    ).toBeTruthy();
    const table = screen.getByRole('table', {
      name: 'Pokrycie skali odklejki',
    });
    expect(within(table).getAllByText('2 (mało)').length).toBeGreaterThan(0);
  });

  it('is happy when every ten has something of each kind', async () => {
    stubApi({
      ...OK,
      'GET /api/admin/sponsors': lists([sponsor('p1')]),
      'GET /api/admin/situations': lists(
        Array.from({ length: 5 }, (_, index) => situation(`s${index}`)),
      ),
    });
    renderScreen(<DashboardPage />);

    expect(
      await screen.findByText(/co najmniej jedna pozycja z każdego rodzaju/),
    ).toBeTruthy();
  });

  it('does not invent a count for a list that did not load, and loads it again on request', async () => {
    const user = userEvent.setup({ delay: null });
    let calls = 0;
    stubApi({
      ...OK,
      'GET /api/admin/sponsors': () => {
        calls += 1;
        return calls === 1
          ? apiError(500, 'internal')
          : lists([sponsor('p1')])();
      },
    });
    renderScreen(<DashboardPage />);

    const sponsors = await card('Sponsorzy');
    await user.click(
      await sponsors.findByRole('button', { name: 'Spróbuj ponownie' }),
    );
    expect(await sponsors.findByText('1')).toBeTruthy();
    expect(calls).toBe(2);
  });

  it('marks the column of a list that failed and says the table is not whole', async () => {
    stubApi({
      ...OK,
      'GET /api/admin/chat-messages': () => apiError(500, 'internal'),
    });
    renderScreen(<DashboardPage />);

    expect(
      await screen.findByText(/Nie wszystkie listy się wczytały/),
    ).toBeTruthy();
    const table = screen.getByRole('table', {
      name: 'Pokrycie skali odklejki',
    });
    expect(within(table).getAllByText('Nie wczytano')).toHaveLength(10);
    expect(screen.queryByText(/Pola bez żadnej pozycji/)).toBeNull();
  });
});

describe('the rest of the dashboard', () => {
  it('still greets the admin and shows the state of the server', async () => {
    stubApi(OK);
    renderScreen(<DashboardPage />);

    expect(await screen.findByText('Witaj, ala.')).toBeTruthy();
    expect(await screen.findByText('1.2.3')).toBeTruthy();
  });

  it('has no accessibility violations', async () => {
    stubApi(OK);
    const { container } = renderScreen(<DashboardPage />);

    await screen.findByText(/Pola bez żadnej pozycji/);
    await screen.findByText('1.2.3');
    await expectNoA11yViolations(container);
  });
});
