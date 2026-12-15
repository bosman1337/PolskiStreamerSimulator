import type { AdminSituationSummary } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import {
  buildCoverage,
  ENOUGH_SITUATIONS,
  isOpen,
  ODKLEJKA_SPANS,
  scaleCoverage,
  statusUse,
  WEEK_SPANS,
} from './coverage';

const STAMP = {
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};
let next = 0;
function situation(
  over: Partial<AdminSituationSummary> = {},
): AdminSituationSummary {
  next += 1;
  return {
    id: `s${next}`,
    title: `Sytuacja ${next}`,
    enabled: true,
    odklejka: { from: 0, to: 100 },
    weeks: null,
    requiredStatusId: null,
    priority: false,
    hidden: false,
    updatedByLogin: null,
    ...STAMP,
    ...over,
  };
}
const many = (count: number, over: Partial<AdminSituationSummary> = {}) =>
  Array.from({ length: count }, () => situation(over));

describe('the spans', () => {
  it('cover the odklejka scale and the weeks with no hole', () => {
    expect(ODKLEJKA_SPANS.map(({ label }) => label)).toEqual([
      '0–9',
      '10–19',
      '20–29',
      '30–39',
      '40–49',
      '50–59',
      '60–69',
      '70–79',
      '80–89',
      '90–100',
    ]);
    WEEK_SPANS.slice(1).forEach(({ from }, index) =>
      expect(from).toBe((WEEK_SPANS[index]?.to ?? 0) + 1),
    );
  });
});

describe('isOpen', () => {
  it('wants a situation that is on, shown and without a required status', () => {
    expect(isOpen(situation())).toBe(true);
    expect(isOpen(situation({ enabled: false }))).toBe(false);
    expect(isOpen(situation({ hidden: true }))).toBe(false);
    expect(isOpen(situation({ requiredStatusId: 's' }))).toBe(false);
  });
});

describe('buildCoverage', () => {
  it('has a gap everywhere when there are no situations', () => {
    const { rows, gaps } = buildCoverage([]);
    expect(rows).toHaveLength(10);
    expect(gaps).toHaveLength(10 * WEEK_SPANS.length);
    expect(gaps[0]).toBe('Odklejka 0–9, tydzień 1–4');
  });

  it('counts a situation of every odklejka and week in every cell', () => {
    const { rows, gaps } = buildCoverage(many(ENOUGH_SITUATIONS));
    expect(gaps).toEqual([]);
    for (const { cells, total } of rows) {
      expect(total).toBe(ENOUGH_SITUATIONS);
      for (const cell of cells) {
        expect(cell).toEqual({ count: ENOUGH_SITUATIONS, level: 'ok' });
      }
    }
  });

  it('calls a cell with fewer than enough situations "low"', () => {
    const { rows, gaps } = buildCoverage(many(ENOUGH_SITUATIONS - 1));
    expect(gaps).toEqual([]);
    expect(rows[0]?.cells[0]).toEqual({
      count: ENOUGH_SITUATIONS - 1,
      level: 'low',
    });
  });

  it('finds the part of the scale that no range reaches', () => {
    const { rows, gaps } = buildCoverage([
      ...many(ENOUGH_SITUATIONS, { odklejka: { from: 0, to: 49 } }),
      ...many(ENOUGH_SITUATIONS, { odklejka: { from: 60, to: 100 } }),
    ]);
    // 50–59 is reached by no range.
    expect(rows[5]?.total).toBe(0);
    expect(rows[4]?.total).toBe(ENOUGH_SITUATIONS);
    expect(rows[5]?.cells.map(({ count }) => count)).toEqual([0, 0, 0, 0, 0]);
    expect(gaps).toHaveLength(WEEK_SPANS.length);
    expect(gaps[0]).toBe('Odklejka 50–59, tydzień 1–4');
  });

  it('takes the worst point inside a cell, not the best', () => {
    // Five end at 14: from 15 on only the two of the whole scale are left.
    const { rows } = buildCoverage([
      ...many(ENOUGH_SITUATIONS, { odklejka: { from: 0, to: 14 } }),
      ...many(2, { odklejka: { from: 0, to: 100 } }),
    ]);
    expect(rows[0]?.cells[0]?.count).toBe(ENOUGH_SITUATIONS + 2);
    expect(rows[1]?.cells[0]).toEqual({ count: 2, level: 'low' });
  });

  it('looks at the weeks: a situation of weeks 5 to 12 leaves 1 to 4 and 13 on bare', () => {
    const { rows } = buildCoverage(
      many(ENOUGH_SITUATIONS, { weeks: { from: 5, to: 12 } }),
    );
    expect(rows[0]?.cells.map(({ level }) => level)).toEqual([
      'gap',
      'ok',
      'gap',
      'gap',
      'gap',
    ]);
  });

  it('finds a gap inside a band: weeks 5 to 8 only leave 9 to 12 empty', () => {
    const { rows } = buildCoverage(
      many(ENOUGH_SITUATIONS, { weeks: { from: 5, to: 8 } }),
    );
    expect(rows[0]?.cells[1]?.count).toBe(0);
  });

  it('does not count the off, the hidden and the ones that need a status', () => {
    const { rows, counts } = buildCoverage([
      situation({ enabled: false }),
      situation({ hidden: true }),
      situation({ requiredStatusId: 's' }),
      situation({ enabled: false, hidden: true }),
      situation(),
    ]);
    expect(rows[0]?.total).toBe(1);
    expect(counts).toEqual({ drawable: 1, needStatus: 1, off: 1, hidden: 2 });
  });
});

describe('statusUse', () => {
  const STATUSES = [
    { id: 'a', name: 'Zbanowany', hidden: false },
    { id: 'b', name: 'Legenda', hidden: false },
    { id: 'c', name: 'Stary', hidden: true },
  ];

  it('counts the situations that need each status and leaves the hidden status out', () => {
    expect(
      statusUse(
        [
          situation({ requiredStatusId: 'a' }),
          situation({ requiredStatusId: 'a' }),
          situation({ requiredStatusId: 'b', enabled: false }),
          situation({ requiredStatusId: 'b', hidden: true }),
        ],
        STATUSES,
      ),
    ).toEqual([
      { id: 'a', name: 'Zbanowany', situations: 2 },
      { id: 'b', name: 'Legenda', situations: 0 },
    ]);
  });
});

describe('scaleCoverage', () => {
  const counts = (ranges: { from: number; to: number }[], enough?: number) =>
    scaleCoverage(ranges, enough).map(({ count }) => count);

  it('has one cell per ten of the scale and a gap in each when there is nothing', () => {
    const cells = scaleCoverage([]);
    expect(cells).toHaveLength(ODKLEJKA_SPANS.length);
    expect(
      cells.every(({ count, level }) => count === 0 && level === 'gap'),
    ).toBe(true);
  });

  it('counts a range of the whole scale in every ten', () => {
    expect(
      counts([
        { from: 0, to: 100 },
        { from: 0, to: 100 },
      ]),
    ).toEqual(Array(10).fill(2));
  });

  it('leaves out the tens a range does not reach', () => {
    expect(counts([{ from: 20, to: 49 }])).toEqual([
      0, 0, 1, 1, 1, 0, 0, 0, 0, 0,
    ]);
  });

  it('takes the worst point of a ten: a range ending at 14 does not cover 10 to 19', () => {
    expect(
      counts([
        { from: 0, to: 14 },
        { from: 0, to: 100 },
      ]).slice(0, 2),
    ).toEqual([2, 1]);
    expect(counts([{ from: 0, to: 14 }]).slice(0, 2)).toEqual([1, 0]);
  });

  it('counts a range that ends on the last point of a ten, and one that starts on the next', () => {
    expect(
      counts([
        { from: 0, to: 9 },
        { from: 10, to: 19 },
      ]).slice(0, 3),
    ).toEqual([1, 1, 0]);
  });

  it('is "low" only below the number that is enough', () => {
    const levels = (enough?: number) =>
      scaleCoverage(
        [
          { from: 0, to: 100 },
          { from: 0, to: 100 },
        ],
        enough,
      )[0]?.level;
    expect(levels()).toBe('ok');
    expect(levels(3)).toBe('low');
    expect(levels(2)).toBe('ok');
  });
});
