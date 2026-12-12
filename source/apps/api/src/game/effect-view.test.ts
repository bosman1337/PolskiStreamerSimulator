import { describe, expect, it } from 'vitest';
import { effectViewOf } from './effect-view.js';

const name = (id: string) => `name of ${id}`;

describe('effectViewOf', () => {
  it('names a granted status', () => {
    expect(
      effectViewOf({ kind: 'grantStatus', statusId: 's' }, null, name),
    ).toEqual({ kind: 'grantStatus', statusId: 's', statusName: 'name of s' });
  });

  it('gives a weekly effect the duration of its own, or the one it was given', () => {
    expect(
      effectViewOf({ kind: 'weeklyPayment', amount: 100 }, 4, name),
    ).toEqual({ kind: 'weeklyPayment', amount: 100, weeks: 4 });
    expect(
      effectViewOf({ kind: 'weeklyPayment', amount: 100 }, null, name),
    ).toEqual({ kind: 'weeklyPayment', amount: 100, weeks: null });
    expect(
      effectViewOf({ kind: 'growth', percent: 50, weeks: 3 }, 9, name),
    ).toEqual({ kind: 'growth', percent: 50, weeks: 3 });
  });

  it('leaves any other effect as it is', () => {
    expect(effectViewOf({ kind: 'money', amount: -5 }, 4, name)).toEqual({
      kind: 'money',
      amount: -5,
    });
  });
});
