import { describe, expect, it } from 'vitest';
import { summaryStep } from '../test/career';
import { scoreRows } from './score';

describe('scoreRows', () => {
  it('writes the score the way the mockup does', () => {
    const rows = scoreRows(summaryStep().score, 'Odłożone z magazynu');

    expect(rows.map(({ label, value }) => [label, value])).toEqual([
      ['Subskrypcje, 600 × 10', '6\u00a0000'],
      ['Kasa, 3\u00a0000 zł', '3\u00a0000'],
      ['Sprzęt, 6 poziomów ponad pierwszy × 500', '3\u00a0000'],
      ['Tygodnie, 52 × 100', '5\u00a0200'],
      ['Razem', '17\u00a0200'],
      ['Punkt startu: Odłożone z magazynu', '× 1,4'],
    ]);
    expect(rows[4]?.total).toBe(true);
  });

  it('says that money below zero adds nothing, and counts levels in Polish', () => {
    const score = summaryStep().score;
    const rows = scoreRows(
      {
        ...score,
        money: { value: -500, weight: 1, points: 0 },
        equipment: { value: 1, weight: 500, points: 500 },
        multiplierPercent: 100,
      },
      'Bogaci starzy',
    );

    expect(rows[1]?.label).toBe('Kasa, \u2212500 zł, nic nie dodaje');
    expect(rows[1]?.value).toBe('0');
    expect(rows[2]?.label).toBe('Sprzęt, 1 poziom ponad pierwszy × 500');
    expect(rows[5]?.value).toBe('× 1');
  });

  it('shows a weight other than one for money', () => {
    const score = summaryStep().score;
    const rows = scoreRows(
      { ...score, money: { value: 3000, weight: 2, points: 6000 } },
      'x',
    );

    expect(rows[1]?.label).toBe('Kasa, 3\u00a0000 zł × 2');
  });
});
