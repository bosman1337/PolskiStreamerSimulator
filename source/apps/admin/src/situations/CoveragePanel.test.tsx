import type { AdminSituationSummary } from '@pss/shared';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoA11yViolations } from '../test/axe';
import { CoveragePanel } from './CoveragePanel';
import { ENOUGH_SITUATIONS } from './coverage';

afterEach(cleanup);

const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
function many(
  count: number,
  over: Partial<AdminSituationSummary> = {},
): AdminSituationSummary[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `s${index}-${JSON.stringify(over)}`,
    title: `Sytuacja ${index}`,
    enabled: true,
    odklejka: { from: 0, to: 100 },
    weeks: null,
    requiredStatusId: null,
    priority: false,
    hidden: false,
    updatedByLogin: null,
    ...STAMP,
    ...over,
  }));
}
const STATUSES = [
  { id: 'a', name: 'Zbanowany', hidden: false },
  { id: 'b', name: 'Legenda', hidden: false },
];

describe('CoveragePanel', () => {
  it('says there are gaps, and shows where after the table is opened', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = render(
      <CoveragePanel
        situations={[
          ...many(ENOUGH_SITUATIONS, { odklejka: { from: 0, to: 49 } }),
          ...many(1, { requiredStatusId: 'a' }),
        ]}
        statuses={STATUSES}
      />,
    );
    screen.getByText(
      'Wypadają: 5. Z wymaganym statusem: 1. Wyłączone: 0. Ukryte: 0.',
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Pola bez żadnej sytuacji: 25.',
    );
    expect(screen.queryByRole('table')).toBeNull();

    await user.click(
      screen.getByRole('button', { name: 'Pokaż tabelę pokrycia' }),
    );
    const table = screen.getByRole('table', {
      name: 'Pokrycie odklejki i tygodni',
    });
    const row = within(table).getByRole('row', { name: /^50–59/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual([
      '0 (brak)',
      '0 (brak)',
      '0 (brak)',
      '0 (brak)',
      '0 (brak)',
      '0',
    ]);
    const first = within(table).getByRole('row', { name: /^0–9/ });
    expect(within(first).getAllByRole('cell')[0]?.textContent).toBe(
      String(ENOUGH_SITUATIONS),
    );
    screen.getByText('Odklejka 50–59, tydzień 1–4');
    screen.getByText('Legenda');
    expect(
      screen.getByRole('heading', {
        name: 'Statusy, których nie wymaga żadna sytuacja',
      }),
    ).toBeTruthy();
    await expectNoA11yViolations(container);
  });

  it('says so when nothing is missing', () => {
    render(
      <CoveragePanel
        situations={[
          ...many(ENOUGH_SITUATIONS),
          ...many(1, { requiredStatusId: 'a' }),
          ...many(1, { requiredStatusId: 'b' }),
        ]}
        statuses={STATUSES}
      />,
    );
    screen.getByText(
      `Każde pole ma co najmniej ${ENOUGH_SITUATIONS} sytuacji.`,
    );
  });

  it('warns about thin content when there is no gap', () => {
    render(<CoveragePanel situations={many(2)} statuses={[]} />);
    screen.getByText(/Nie ma luk, ale w 50 polach jest mniej niż 5 sytuacji\./);
  });

  it('names the one cell that has no situation', () => {
    render(
      <CoveragePanel
        situations={[
          ...many(ENOUGH_SITUATIONS, { weeks: { from: 1, to: 52 } }),
        ]}
        statuses={[]}
      />,
    );
    screen.getByText(/Pola bez żadnej sytuacji: 10\./);
  });

  it('hides the table again and leaves the statuses out when none loaded', async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <CoveragePanel situations={many(ENOUGH_SITUATIONS)} statuses={[]} />,
    );
    const toggle = screen.getByRole('button', {
      name: 'Pokaż tabelę pokrycia',
    });
    await user.click(toggle);
    expect(screen.queryByText(/Statusy, których nie wymaga/)).toBeNull();
    await user.click(
      screen.getByRole('button', { name: 'Ukryj tabelę pokrycia' }),
    );
    expect(screen.queryByRole('table')).toBeNull();
  });
});
