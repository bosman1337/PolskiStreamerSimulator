import type { GameplaySettings, OtherSettings } from '@pss/shared';
import { z } from 'zod';

// The shapes of the settings rows (docs/10-admin-panel.md). The rows are written by the seed and
// by the admin panel, so a row that does not fit is a bug somewhere else; reading it through a
// schema turns that into one clear error here, not a wrong number deep in a career.

const wholeNumber = z.number().int();
const nonNegative = wholeNumber.min(0);
const positive = wholeNumber.min(1);
const percent = wholeNumber.min(0).max(100);

const equipmentLevels = z.object({
  microphone: positive,
  camera: positive,
  computer: positive,
  monitor: positive,
});

const startingPoint = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  money: wholeNumber,
  equipment: equipmentLevels,
  subscriptions: nonNegative,
  scoreMultiplierPercent: positive,
});

export const gameplaySettingsSchema = z.object({
  careerLengthWeeks: positive,
  bankruptcyLimit: wholeNumber,
  extraSituationChancePercent: percent,
  incomePerSubscription: nonNegative,
  livingCosts: nonNegative,
  baseGrowthPercent: nonNegative,
  baseGrowthMinimum: nonNegative,
  startingOdklejka: wholeNumber.min(0).max(100),
  sponsorChancePercent: percent,
  sponsorIntervalWeeks: positive,
  sponsorDurationWeeks: positive,
  statusOfferRetryWeeks: positive,
  equipment: z.object({
    maxLevel: positive,
    upgradePrices: z.array(nonNegative),
    rollModifiers: z.array(wholeNumber),
  }),
  startingPoints: z.array(startingPoint).min(1),
  scoreWeights: z.object({
    subscription: nonNegative,
    money: nonNegative,
    equipmentLevel: nonNegative,
    week: nonNegative,
  }),
}) satisfies z.ZodType<GameplaySettings>;

/** The rows of `other_settings`, by key, as the API reads them. */
export const otherSettingsSchema = z.object({
  supportLink: z.string().min(1).nullable(),
  thresholdPresets: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      threshold: wholeNumber,
    }),
  ),
  rankingSize: positive,
  nicknameMinLength: positive,
  nicknameMaxLength: positive,
  abandonedCareerDays: positive,
}) satisfies z.ZodType<OtherSettings>;
