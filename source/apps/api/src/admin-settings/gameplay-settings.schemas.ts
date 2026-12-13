import {
  ADMIN_SETTINGS_LIMITS,
  EQUIPMENT_ITEMS,
  type GameplaySettings,
  MONEY_MAX,
  MONEY_MIN,
  ODKLEJKA_MAX,
  ODKLEJKA_MIN,
  type SaveGameplaySettingsRequest,
  SUBSCRIPTIONS_MAX,
} from '@pss/shared';
import { z } from 'zod';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { highestScore, INT4_MAX } from './highest-score.js';
import {
  foldedName,
  repeatedAt,
  settingId,
  settingName,
  whole,
} from './setting-fields.js';

// What a new version of the gameplay settings is checked for (docs/17-admin-settings.md, "What is
// checked: the gameplay settings"). The bounds of one field are in the shape; the rules that
// join fields are in the refinement below.

const LIMITS = ADMIN_SETTINGS_LIMITS;
const weeks = whole(1, LIMITS.maxWeeks);
const percent = whole(0, 100);
const amountOfMoney = whole(0, MONEY_MAX);
// Above MONEY_MIN, as the bankruptcy limit: a start at MONEY_MIN would leave no limit to save.
const aboveMoneyMin = whole(MONEY_MIN + 1, MONEY_MAX);
const level = whole(1, LIMITS.maxEquipmentLevel);
const weight = z.number().int().min(0);

const startingPoint = z
  .object({
    id: settingId,
    name: settingName,
    money: aboveMoneyMin,
    equipment: z
      .object({
        microphone: level,
        camera: level,
        computer: level,
        monitor: level,
      })
      .strict(),
    subscriptions: whole(0, SUBSCRIPTIONS_MAX),
    scoreMultiplierPercent: whole(1, LIMITS.maxScoreMultiplierPercent),
  })
  .strict();

const fields = z
  .object({
    careerLengthWeeks: weeks,
    // Above MONEY_MIN: money could never go below a limit at it (RUL-2 rule 3).
    bankruptcyLimit: aboveMoneyMin,
    extraSituationChancePercent: percent,
    incomePerSubscription: amountOfMoney,
    livingCosts: amountOfMoney,
    baseGrowthPercent: percent,
    baseGrowthMinimum: whole(0, SUBSCRIPTIONS_MAX),
    startingOdklejka: whole(ODKLEJKA_MIN, ODKLEJKA_MAX),
    sponsorChancePercent: percent,
    sponsorIntervalWeeks: weeks,
    sponsorDurationWeeks: weeks,
    statusOfferRetryWeeks: weeks,
    equipment: z
      .object({
        maxLevel: level,
        upgradePrices: z.array(amountOfMoney).max(LIMITS.maxEquipmentLevel),
        rollModifiers: z
          .array(whole(-LIMITS.maxRollModifier, LIMITS.maxRollModifier))
          .max(LIMITS.maxEquipmentLevel),
      })
      .strict(),
    startingPoints: z.array(startingPoint).min(1).max(LIMITS.maxStartingPoints),
    scoreWeights: z
      .object({
        subscription: weight,
        money: weight,
        equipmentLevel: weight,
        week: weight,
      })
      .strict(),
  })
  .strict();

type Fields = z.output<typeof fields>;
type Report = (path: (string | number)[], message: string) => void;

function checkEquipment({ equipment }: Fields, report: Report): void {
  if (equipment.upgradePrices.length !== equipment.maxLevel - 1) {
    report(
      ['equipment', 'upgradePrices'],
      'Give one price for each level above the first.',
    );
  }
  if (equipment.rollModifiers.length !== equipment.maxLevel) {
    report(['equipment', 'rollModifiers'], 'Give one modifier for each level.');
  }
}

function checkStartingPoints(settings: Fields, report: Report): void {
  const points = settings.startingPoints;
  for (const index of repeatedAt(points.map((point) => point.id))) {
    report(['startingPoints', index, 'id'], 'Another starting point has it.');
  }
  for (const index of repeatedAt(points.map((p) => foldedName(p.name)))) {
    report(['startingPoints', index, 'name'], 'Another starting point has it.');
  }
  points.forEach((point, index) => {
    for (const item of EQUIPMENT_ITEMS) {
      if (point.equipment[item] > settings.equipment.maxLevel) {
        report(
          ['startingPoints', index, 'equipment', item],
          'Above the highest equipment level.',
        );
      }
    }
  });
}

function checkBankruptcyLimit(settings: Fields, report: Report): void {
  // RUL-2 rule 3: a career from such a point would be bankrupt at its first check.
  if (settings.startingPoints.some((p) => settings.bankruptcyLimit > p.money)) {
    report(
      ['bankruptcyLimit'],
      'It must be at most the money of every starting point.',
    );
  }
}

function checkHighestScore(settings: Fields, report: Report): void {
  // RUL-6: the score and its points are stored as int4.
  const { sum, total } = highestScore(settings);
  if (sum > INT4_MAX || total > INT4_MAX) {
    report(
      ['scoreWeights'],
      'The highest possible score would not fit the database.',
    );
  }
}

/** The whole gameplay settings of a new version, checked. */
export const gameplaySettingsInput = fields.superRefine((settings, context) => {
  const report: Report = (path, message) => {
    context.addIssue({ code: 'custom', path, message });
  };
  checkEquipment(settings, report);
  checkStartingPoints(settings, report);
  checkBankruptcyLimit(settings, report);
  checkHighestScore(settings, report);
}) satisfies z.ZodType<GameplaySettings>;

const saveGameplaySettings = z
  .object({
    basedOnVersion: whole(1, INT4_MAX),
    settings: gameplaySettingsInput,
  })
  .strict() satisfies z.ZodType<SaveGameplaySettingsRequest>;

/** For `@Body(...)` of `POST /api/admin/settings/gameplay`. */
export const saveGameplaySettingsPipe = new ZodValidationPipe(
  saveGameplaySettings,
);
