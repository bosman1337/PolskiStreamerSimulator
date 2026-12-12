import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { formatReport, grouped, percent } from './report.js';
import type { RunSummary } from './summary.js';

const [hard, , easy] = DEFAULT_SETTINGS.startingPoints;

const HARD_RUN: RunSummary = {
  careers: 4,
  bankruptcyPercent: 50,
  bankruptcyWeek: 5,
  subscriptionsMedian: 56,
  subscriptionsTop10: 307,
  moneyMedian: -1034,
  maxedEquipmentPercent: 0,
  scoreSumMedian: 1400,
  scoreMedian: 2800,
  scoreTop10: 25_808,
};

const EASY_RUN: RunSummary = {
  careers: 4,
  bankruptcyPercent: 0,
  bankruptcyWeek: null,
  subscriptionsMedian: 570,
  subscriptionsTop10: 2209,
  moneyMedian: 3482,
  maxedEquipmentPercent: 9.5,
  scoreSumMedian: 19_400,
  scoreMedian: 19_400,
  scoreTop10: 43_722,
};

const HEADER = {
  settings: 'version 1 (the seed migration)',
  careers: 20_000,
  player: 'bestAverage, keeps 0 zł when buying equipment',
  seed: 1,
};

describe('grouped', () => {
  it.each([
    [0, '0'],
    [999, '999'],
    [1000, '1 000'],
    [24_080, '24 080'],
    [1_234_567, '1 234 567'],
    [-1034, '−1 034'],
    [12.6, '13'],
    [-0.4, '0'],
  ])('writes %d as %s', (value, text) => {
    expect(grouped(value)).toBe(text);
  });
});

describe('percent', () => {
  it.each([
    [0, '0.0%'],
    [0.02, 'under 0.1%'],
    [0.05, '0.1%'],
    [24.06, '24.1%'],
    [100, '100.0%'],
  ])('writes %d as %s', (value, text) => {
    expect(percent(value)).toBe(text);
  });
});

describe('formatReport', () => {
  it('writes a table per content, a column per starting point', () => {
    expect(
      formatReport(HEADER, [
        {
          title: 'Typical effects',
          runs: [
            { startingPoint: hard!, summary: HARD_RUN },
            { startingPoint: easy!, summary: EASY_RUN },
          ],
        },
      ]),
    ).toBe(
      [
        '# Balance simulation',
        '',
        '- Settings: version 1 (the seed migration)',
        '- Careers: 20 000 per starting point and content',
        '- Player: bestAverage, keeps 0 zł when buying equipment',
        '- Seed: 1',
        '',
        '## Typical effects',
        '',
        '| Result | Laptop w pokoju u rodziców (hard, ×2) | Bogaci starzy (easy, ×1) |',
        '|--------|---|---|',
        '| Careers ending in bankruptcy | 50.0% (median week 5) | 0.0% |',
        '| Subscriptions at the end, median | 56 | 570 |',
        '| Subscriptions at the end, best 10% | 307 | 2 209 |',
        '| Money at the end, median | −1 034 zł | 3 482 zł |',
        '| Careers ending with every item at the top level | 0.0% | 9.5% |',
        '| Score before the multiplier, median | 1 400 | 19 400 |',
        '| Score with the multiplier, median | 2 800 | 19 400 |',
        '| Score with the multiplier, best 10% | 25 808 | 43 722 |',
        '| Multiplier that would even out the medians | ×13.86 | ×1.00 |',
        '',
      ].join('\n'),
    );
  });

  it('gives no multiplier to a run that scores nothing', () => {
    const report = formatReport(HEADER, [
      {
        title: 'Nothing',
        runs: [
          { startingPoint: hard!, summary: { ...HARD_RUN, scoreSumMedian: 0 } },
        ],
      },
    ]);
    expect(report).toContain(
      '| Multiplier that would even out the medians | — |',
    );
  });
});
