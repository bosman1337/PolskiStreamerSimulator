import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  gameplaySettingsSchema,
  otherSettingsSchema,
} from './settings-schema.js';

const OTHER = {
  supportLink: null,
  thresholdPresets: [{ id: 'easy', name: 'Łatwy', threshold: 8 }],
  rankingSize: 100,
  nicknameMinLength: 3,
  nicknameMaxLength: 20,
  abandonedCareerDays: 30,
};

describe('gameplaySettingsSchema', () => {
  it('accepts the defaults, which are the seed of version 1', () => {
    expect(gameplaySettingsSchema.parse(DEFAULT_SETTINGS)).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('refuses a missing field, a fraction and a starting point list that is empty', () => {
    const without: Partial<typeof DEFAULT_SETTINGS> = { ...DEFAULT_SETTINGS };
    delete without.careerLengthWeeks;
    expect(() => gameplaySettingsSchema.parse(without)).toThrow();
    expect(() =>
      gameplaySettingsSchema.parse({ ...DEFAULT_SETTINGS, livingCosts: 1.5 }),
    ).toThrow();
    expect(() =>
      gameplaySettingsSchema.parse({ ...DEFAULT_SETTINGS, startingPoints: [] }),
    ).toThrow();
  });

  it('refuses an equipment level below 1 and a chance outside 0-100', () => {
    const [first, ...rest] = DEFAULT_SETTINGS.startingPoints;
    expect(() =>
      gameplaySettingsSchema.parse({
        ...DEFAULT_SETTINGS,
        startingPoints: [
          { ...first, equipment: { ...first!.equipment, camera: 0 } },
          ...rest,
        ],
      }),
    ).toThrow();
    expect(() =>
      gameplaySettingsSchema.parse({
        ...DEFAULT_SETTINGS,
        sponsorChancePercent: 101,
      }),
    ).toThrow();
  });
});

describe('otherSettingsSchema', () => {
  it('accepts the seeded settings, with and without a support link', () => {
    expect(otherSettingsSchema.parse(OTHER)).toEqual(OTHER);
    const withLink = { ...OTHER, supportLink: 'https://buycoffee.to/x' };
    expect(otherSettingsSchema.parse(withLink)).toEqual(withLink);
  });

  it('refuses a missing key and an empty support link', () => {
    const without: Partial<typeof OTHER> = { ...OTHER };
    delete without.nicknameMaxLength;
    expect(() => otherSettingsSchema.parse(without)).toThrow();
    expect(() =>
      otherSettingsSchema.parse({ ...OTHER, supportLink: '' }),
    ).toThrow();
  });
});
