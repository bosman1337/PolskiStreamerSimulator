import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { DataTable, type Column } from './DataTable';

afterEach(cleanup);

type Entry = { position: number; nick: string; score: number };

const ENTRIES: Entry[] = [
  { position: 1, nick: 'Szalony_Kabanos', score: 24080 },
  { position: 2, nick: 'KrolowaLodu', score: 19500 },
];

const COLUMNS: Column<Entry>[] = [
  {
    key: 'position',
    header: 'Miejsce',
    cell: (e) => e.position,
    rowHeader: true,
  },
  { key: 'nick', header: 'Nick', cell: (e) => e.nick },
  { key: 'score', header: 'Wynik', cell: (e) => e.score, align: 'end' },
];

function table(props: Partial<Parameters<typeof DataTable<Entry>>[0]> = {}) {
  return (
    <DataTable
      caption="Ranking"
      columns={COLUMNS}
      rows={ENTRIES}
      rowKey={(e) => e.nick}
      emptyText="Ranking jest jeszcze pusty."
      {...props}
    />
  );
}

describe('DataTable', () => {
  it('is a table with a name, column headers and one row per entry', () => {
    render(table());

    const grid = screen.getByRole('table', { name: 'Ranking' });
    expect(
      within(grid)
        .getAllByRole('columnheader')
        .map((h) => h.textContent),
    ).toEqual(['Miejsce', 'Nick', 'Wynik']);
    const rows = within(grid).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      '1Szalony_Kabanos24080',
      '2KrolowaLodu19500',
    ]);
    expect(
      within(grid)
        .getAllByRole('rowheader')
        .map((h) => h.textContent),
    ).toEqual(['1', '2']);
  });

  it('marks the own row in words and for assistive technology', () => {
    render(table({ isOwn: (e) => e.nick === 'KrolowaLodu' }));

    const own = screen.getByRole('row', { name: /KrolowaLodu/ });
    expect(own.getAttribute('aria-current')).toBe('true');
    expect(own.textContent).toContain('Twój wynik: 2');
    expect(own.className).toBe('pss-table-own');
    const other = screen.getByRole('row', { name: /Szalony_Kabanos/ });
    expect(other.hasAttribute('aria-current')).toBe(false);
  });

  it('writes the empty state instead of an empty table', () => {
    render(table({ rows: [] }));

    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Ranking jest jeszcze pusty.')).toBeTruthy();
  });

  it('has no accessibility violations in any theme, full or empty', async () => {
    await expectAccessibleInEveryTheme(
      <div>
        {table({ isOwn: (e) => e.position === 1 })}
        {table({ rows: [] })}
      </div>,
    );
  });
});
