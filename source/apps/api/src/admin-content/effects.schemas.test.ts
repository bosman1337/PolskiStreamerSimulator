import { describe, expect, it } from 'vitest';
import {
  grantedStatusIds,
  sponsorEffectSchema,
  statusEffectSchema,
} from './effects.schemas.js';

const ID = '8f14e45f-ceea-467a-9d2f-4b6d5c9a1e10';

const valid = [
  { kind: 'money', amount: -300 },
  { kind: 'subscriptions', amount: 50 },
  { kind: 'subscriptionsPercent', percent: 8, minimum: null },
  { kind: 'subscriptionsPercent', percent: -5, minimum: 10 },
  { kind: 'odklejka', amount: -100 },
  { kind: 'equipment', item: 'microphone', levels: 1 },
  { kind: 'grantStatus', statusId: ID },
  { kind: 'endCareer' },
  { kind: 'growth', percent: 50 },
  { kind: 'weeklyPayment', amount: -200 },
];

describe('the effects of a sponsor', () => {
  it('takes every effect of the catalog', () => {
    for (const effect of valid) {
      expect(sponsorEffectSchema.safeParse(effect).success, effect.kind).toBe(
        true,
      );
    }
  });

  it('refuses a duration: a sponsor effect lasts as long as the sponsor', () => {
    expect(
      sponsorEffectSchema.safeParse({ kind: 'growth', percent: 50, weeks: 4 })
        .success,
    ).toBe(false);
  });

  it('refuses an effect that moves nothing, or that is not whole', () => {
    for (const effect of [
      { kind: 'money', amount: 0 },
      { kind: 'money', amount: 1.5 },
      { kind: 'subscriptions', amount: 0 },
      { kind: 'subscriptionsPercent', percent: 0, minimum: null },
      { kind: 'odklejka', amount: 0 },
      { kind: 'equipment', item: 'camera', levels: 0 },
      { kind: 'growth', percent: 0 },
      { kind: 'weeklyPayment', amount: 0 },
      { kind: 'weeklyPayment', amount: Number.NaN },
    ]) {
      expect(
        sponsorEffectSchema.safeParse(effect).success,
        JSON.stringify(effect),
      ).toBe(false);
    }
  });

  it('keeps the numbers inside the bounds, either way', () => {
    expect(
      sponsorEffectSchema.safeParse({ kind: 'money', amount: 1_000_000 })
        .success,
    ).toBe(true);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'money', amount: -1_000_000 })
        .success,
    ).toBe(true);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'money', amount: 1_000_001 })
        .success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'growth', percent: 1000 }).success,
    ).toBe(true);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'growth', percent: -1001 }).success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'odklejka', amount: 101 }).success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({
        kind: 'equipment',
        item: 'monitor',
        levels: 11,
      }).success,
    ).toBe(false);
  });

  it('wants a minimum that is null or not negative', () => {
    const percent = { kind: 'subscriptionsPercent', percent: 8 };
    expect(sponsorEffectSchema.safeParse({ ...percent }).success).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({ ...percent, minimum: -1 }).success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({ ...percent, minimum: 0 }).success,
    ).toBe(true);
  });

  it('knows the four equipment items and the kinds of the catalog only', () => {
    expect(
      sponsorEffectSchema.safeParse({
        kind: 'equipment',
        item: 'chair',
        levels: 1,
      }).success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'loot', amount: 1 }).success,
    ).toBe(false);
    expect(sponsorEffectSchema.safeParse({ amount: 1 }).success).toBe(false);
    expect(sponsorEffectSchema.safeParse('money').success).toBe(false);
  });

  it('refuses a field the effect does not have', () => {
    expect(
      sponsorEffectSchema.safeParse({ kind: 'endCareer', amount: 1 }).success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({
        kind: 'grantStatus',
        statusId: ID,
        extra: 1,
      }).success,
    ).toBe(false);
  });

  it('keeps the id of a status in lower case', () => {
    const parsed = sponsorEffectSchema.safeParse({
      kind: 'grantStatus',
      statusId: ID.toUpperCase(),
    });
    expect(parsed.success && parsed.data).toEqual({
      kind: 'grantStatus',
      statusId: ID,
    });
  });

  it('wants the id of a status to look like an id', () => {
    expect(
      sponsorEffectSchema.safeParse({ kind: 'grantStatus', statusId: 'abc' })
        .success,
    ).toBe(false);
    expect(
      sponsorEffectSchema.safeParse({ kind: 'grantStatus', statusId: 5 })
        .success,
    ).toBe(false);
  });
});

describe('the effects of a status', () => {
  it('takes the weekly effects only', () => {
    expect(
      statusEffectSchema.safeParse({ kind: 'growth', percent: 20 }).success,
    ).toBe(true);
    expect(
      statusEffectSchema.safeParse({ kind: 'weeklyPayment', amount: 300 })
        .success,
    ).toBe(true);
    for (const effect of valid.filter(
      (entry) => entry.kind !== 'growth' && entry.kind !== 'weeklyPayment',
    )) {
      expect(statusEffectSchema.safeParse(effect).success, effect.kind).toBe(
        false,
      );
    }
  });
});

describe('grantedStatusIds', () => {
  it('lists the statuses the effects grant, in lower case, in order', () => {
    expect(
      grantedStatusIds([
        { kind: 'money' },
        { kind: 'grantStatus', statusId: ID.toUpperCase() },
        { kind: 'grantStatus', statusId: 'b' },
        { kind: 'grantStatus' },
      ]),
    ).toEqual([ID, 'b']);
    expect(grantedStatusIds([])).toEqual([]);
  });
});
