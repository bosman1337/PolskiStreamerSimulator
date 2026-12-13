import type { EffectView } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import {
  describeActiveEffect,
  describeEffect,
  describeEffects,
  effectsDirection,
} from './effects';

const MINUS = '\u2212';

describe('describeEffect', () => {
  const cases: [EffectView, string][] = [
    [{ kind: 'money', amount: -200 }, `kasa ${MINUS}200 zł`],
    [{ kind: 'subscriptions', amount: 50 }, '+50 subów'],
    [
      { kind: 'subscriptionsPercent', percent: 14, minimum: 18 },
      '+14% subów, co najmniej +18',
    ],
    [
      { kind: 'subscriptionsPercent', percent: -5, minimum: 10 },
      `${MINUS}5% subów, co najmniej ${MINUS}10`,
    ],
    [
      { kind: 'subscriptionsPercent', percent: -5, minimum: null },
      `${MINUS}5% subów`,
    ],
    [{ kind: 'odklejka', amount: 10 }, 'odklejka +10'],
    [
      { kind: 'equipment', item: 'microphone', levels: 1 },
      'mikrofon +1 poziom',
    ],
    [
      { kind: 'equipment', item: 'computer', levels: -2 },
      `komputer ${MINUS}2 poziomy`,
    ],
    [
      { kind: 'grantStatus', statusId: 'celeb', statusName: 'Celebryta' },
      'status „Celebryta”',
    ],
    [{ kind: 'endCareer' }, 'koniec kariery'],
    [
      { kind: 'weeklyPayment', amount: 300, weeks: 4 },
      '+300 zł co tydzień (4 tygodnie)',
    ],
    [
      { kind: 'growth', percent: 50, weeks: null },
      'wzrost subów +50% (do końca kariery)',
    ],
  ];

  it.each(cases)('writes %j', (effect, text) => {
    expect(describeEffect(effect)).toBe(text);
  });

  it('says that nothing happens, and joins several effects', () => {
    expect(describeEffects([])).toBe('bez zmian');
    expect(
      describeEffects([
        { kind: 'subscriptionsPercent', percent: -15, minimum: null },
        { kind: 'odklejka', amount: 10 },
      ]),
    ).toBe(`${MINUS}15% subów, odklejka +10`);
  });
});

describe('describeActiveEffect', () => {
  it('counts the weeks left, and has no end for a status', () => {
    expect(
      describeActiveEffect({
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 2,
        source: { kind: 'sponsor', sponsorId: 'byk' },
      } as never),
    ).toBe('+300 zł co tydzień, jeszcze 2 tygodnie');
    expect(
      describeActiveEffect({
        effect: { kind: 'growth', percent: -50 },
        weeksLeft: null,
        source: { kind: 'status', statusId: 'x' },
      } as never),
    ).toBe(`wzrost subów ${MINUS}50%, do końca kariery`);
  });
});

describe('effectsDirection', () => {
  it('is up for gains, down for losses and for more odklejka, neutral otherwise', () => {
    expect(effectsDirection([{ kind: 'subscriptions', amount: 5 }])).toBe('up');
    expect(
      effectsDirection([
        { kind: 'subscriptionsPercent', percent: -2, minimum: null },
      ]),
    ).toBe('down');
    expect(effectsDirection([{ kind: 'odklejka', amount: 5 }])).toBe('down');
    expect(effectsDirection([{ kind: 'odklejka', amount: -5 }])).toBe('up');
    expect(effectsDirection([{ kind: 'endCareer' }])).toBe('down');
    expect(
      effectsDirection([
        { kind: 'money', amount: 500 },
        { kind: 'subscriptions', amount: 50 },
        { kind: 'endCareer' },
      ]),
    ).toBe('down');
    expect(
      effectsDirection([{ kind: 'equipment', item: 'camera', levels: 1 }]),
    ).toBe('up');
    expect(effectsDirection([{ kind: 'money', amount: 10 }])).toBe('up');
    expect(effectsDirection([{ kind: 'growth', percent: 10, weeks: 2 }])).toBe(
      'up',
    );
    expect(
      effectsDirection([{ kind: 'weeklyPayment', amount: -10, weeks: 2 }]),
    ).toBe('down');
    expect(
      effectsDirection([
        { kind: 'grantStatus', statusId: 's', statusName: 'S' },
      ]),
    ).toBe('neutral');
    expect(effectsDirection([])).toBe('neutral');
  });
});
