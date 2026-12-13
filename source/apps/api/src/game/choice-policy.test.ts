import type { Choice } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { duelState, withStats } from '../../test/rules-fixtures.js';
import { blockersOf } from './choice-policy.js';

const choice = (overrides: Partial<Choice> = {}): Choice =>
  ({
    id: 'c',
    label: 'c',
    cost: 0,
    requirements: { odklejka: null, statusId: null },
    kind: 'noRoll',
    outcome: { text: 'x', effects: [] },
    ...overrides,
  }) as Choice;

describe('blockersOf', () => {
  it('is empty for a choice with no cost and no requirement', () => {
    expect(blockersOf(choice(), duelState)).toEqual([]);
  });

  it('blocks a cost above the money, and not a cost of exactly the money', () => {
    expect(blockersOf(choice({ cost: 1851 }), duelState)).toEqual([
      { reason: 'money', cost: 1851 },
    ]);
    expect(blockersOf(choice({ cost: 1850 }), duelState)).toEqual([]);
  });

  it('never blocks a free choice for money, also below 0', () => {
    expect(blockersOf(choice(), withStats(duelState, { money: -500 }))).toEqual(
      [],
    );
    expect(
      blockersOf(choice({ cost: 1 }), withStats(duelState, { money: -500 })),
    ).toEqual([{ reason: 'money', cost: 1 }]);
  });

  it('blocks an odklejka outside the range, the ends included in it', () => {
    const needs = (from: number, to: number) =>
      choice({ requirements: { odklejka: { from, to }, statusId: null } });
    expect(blockersOf(needs(35, 40), duelState)).toEqual([]);
    expect(blockersOf(needs(30, 35), duelState)).toEqual([]);
    expect(blockersOf(needs(36, 40), duelState)).toEqual([
      { reason: 'odklejka', required: { from: 36, to: 40 } },
    ]);
    expect(blockersOf(needs(0, 34), duelState)).toEqual([
      { reason: 'odklejka', required: { from: 0, to: 34 } },
    ]);
  });

  it('blocks a status the career lacks, and not one it holds', () => {
    const needs = choice({
      requirements: { odklejka: null, statusId: 'partner-network' },
    });
    expect(blockersOf(needs, duelState)).toEqual([
      { reason: 'status', statusId: 'partner-network' },
    ]);
    expect(
      blockersOf(needs, { ...duelState, statusIds: ['partner-network'] }),
    ).toEqual([]);
  });

  it('lists every reason, in the order odklejka, status, money', () => {
    const all = choice({
      cost: 5000,
      requirements: { odklejka: { from: 90, to: 100 }, statusId: 's' },
    });
    expect(blockersOf(all, duelState).map((b) => b.reason)).toEqual([
      'odklejka',
      'status',
      'money',
    ]);
  });
});
