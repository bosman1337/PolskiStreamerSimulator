import { describe, expect, it } from 'vitest';
import {
  outcomeEffectsSchema,
  sponsorEffectsSchema,
  statusEffectsSchema,
} from './effects-schema.js';

const INSTANT = [
  { kind: 'money', amount: -300 },
  { kind: 'subscriptions', amount: 50 },
  { kind: 'subscriptionsPercent', percent: 8, minimum: null },
  { kind: 'subscriptionsPercent', percent: -5, minimum: 10 },
  { kind: 'odklejka', amount: 7 },
  { kind: 'equipment', item: 'microphone', levels: 1 },
  { kind: 'grantStatus', statusId: 's1' },
  { kind: 'endCareer' },
];

describe('the effects of an outcome', () => {
  it('reads every instant effect and weekly ones with their duration', () => {
    const effects = [
      ...INSTANT,
      { kind: 'growth', percent: 50, weeks: 4 },
      { kind: 'weeklyPayment', amount: 300, weeks: 4 },
    ];
    expect(outcomeEffectsSchema.parse(effects)).toEqual(effects);
  });

  it.each([
    ['a weekly effect without a duration', [{ kind: 'growth', percent: 50 }]],
    ['a duration of 0 weeks', [{ kind: 'growth', percent: 50, weeks: 0 }]],
    ['an unknown kind', [{ kind: 'dance' }]],
    ['a fraction', [{ kind: 'money', amount: 1.5 }]],
    [
      'an unknown equipment item',
      [{ kind: 'equipment', item: 'chair', levels: 1 }],
    ],
    ['something that is not a list', { kind: 'money', amount: 1 }],
  ])('refuses %s', (_name, value) => {
    expect(() => outcomeEffectsSchema.parse(value)).toThrow();
  });
});

describe('the effects of a sponsor', () => {
  it('reads weekly effects without a duration: they last as long as the sponsor', () => {
    const effects = [
      ...INSTANT,
      { kind: 'growth', percent: -50 },
      { kind: 'weeklyPayment', amount: 300 },
    ];
    expect(sponsorEffectsSchema.parse(effects)).toEqual(effects);
  });
});

describe('the effects of a status', () => {
  it('reads weekly effects', () => {
    const effects = [{ kind: 'weeklyPayment', amount: 150 }];
    expect(statusEffectsSchema.parse(effects)).toEqual(effects);
  });

  it('refuses an instant effect: a status only works week by week', () => {
    expect(() =>
      statusEffectsSchema.parse([{ kind: 'money', amount: 1 }]),
    ).toThrow();
  });
});
