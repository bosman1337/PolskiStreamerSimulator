import { assertType, describe, expect, expectTypeOf, it } from 'vitest';
import { EFFECT_KINDS } from './index.js';
import type {
  EffectKind,
  OutcomeEffect,
  SponsorEffect,
  StatusEffect,
} from './index.js';

describe('the effects catalog', () => {
  it('lists every kind of effect once', () => {
    expectTypeOf<(typeof EFFECT_KINDS)[number]>().toEqualTypeOf<EffectKind>();
    expect(new Set(EFFECT_KINDS).size).toBe(EFFECT_KINDS.length);
  });

  it('holds the examples of docs/04-events.md', () => {
    const examples: OutcomeEffect[] = [
      { kind: 'equipment', item: 'microphone', levels: 1 },
      { kind: 'equipment', item: 'computer', levels: -1 },
      { kind: 'growth', percent: 50, weeks: 4 },
      { kind: 'growth', percent: -50, weeks: 4 },
      { kind: 'money', amount: 500 },
      { kind: 'money', amount: -300 },
      { kind: 'subscriptionsPercent', percent: 8, minimum: 10 },
      { kind: 'subscriptionsPercent', percent: -5, minimum: null },
      { kind: 'subscriptions', amount: 50 },
      { kind: 'odklejka', amount: 7 },
      { kind: 'odklejka', amount: -5 },
      { kind: 'weeklyPayment', amount: 300, weeks: 4 },
      { kind: 'grantStatus', statusId: 'partner-network' },
      { kind: 'endCareer' },
    ];
    expect(new Set(examples.map((effect) => effect.kind))).toEqual(
      new Set(EFFECT_KINDS),
    );
  });

  it('takes the duration of a weekly effect from where the effect comes from', () => {
    // An outcome's weekly effect says how many weeks it lasts.
    assertType<OutcomeEffect>({ kind: 'growth', percent: 50, weeks: 4 });
    // @ts-expect-error -- an outcome's weekly effect needs its weeks
    assertType<OutcomeEffect>({ kind: 'growth', percent: 50 });
    // A sponsor's weekly effects last as long as the sponsor, a setting.
    assertType<SponsorEffect>({ kind: 'weeklyPayment', amount: 300 });
    // @ts-expect-error -- the sponsor duration applies, not weeks of its own
    assertType<SponsorEffect>({ kind: 'growth', percent: 50, weeks: 4 });
    // A status carries only permanent weekly effects.
    assertType<StatusEffect>({ kind: 'weeklyPayment', amount: 100 });
    // @ts-expect-error -- a status has no one-off effects
    assertType<StatusEffect>({ kind: 'money', amount: 100 });
  });
});
