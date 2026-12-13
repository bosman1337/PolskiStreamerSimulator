import {
  ADMIN_SETTINGS_LIMITS,
  EQUIPMENT_ITEMS,
  MONEY_MAX,
  MONEY_MIN,
  ODKLEJKA_MAX,
  ODKLEJKA_MIN,
  SUBSCRIPTIONS_MAX,
  type EquipmentItem,
  type GameplaySettings,
  type StartingPoint,
} from '@pss/shared';
import { placeholderProblem } from '../content/placeholders';
import { oneLineProblem, textLength } from '../content/validation';
import { numberProblem, parseWhole } from './numbers';

const LIMITS = ADMIN_SETTINGS_LIMITS;

/** The highest number the database keeps for a score (`int4`). */
export const INT4_MAX = 2_147_483_647;

/** A number of the form that has no list inside it. */
export const SIMPLE_KEYS = [
  'careerLengthWeeks',
  'extraSituationChancePercent',
  'startingOdklejka',
  'bankruptcyLimit',
  'incomePerSubscription',
  'livingCosts',
  'baseGrowthPercent',
  'baseGrowthMinimum',
  'sponsorChancePercent',
  'sponsorIntervalWeeks',
  'sponsorDurationWeeks',
  'statusOfferRetryWeeks',
] as const;
export type SimpleKey = (typeof SIMPLE_KEYS)[number];

export const WEIGHT_KEYS = [
  'subscription',
  'money',
  'equipmentLevel',
  'week',
] as const;
export type WeightKey = (typeof WEIGHT_KEYS)[number];

/** What one number of the form is: its name, its limits and a line of help. */
export interface NumberSpec {
  label: string;
  min: number;
  max: number;
  help: string;
}

/** The limits are those of the API (docs/17-admin-settings.md); the API decides. */
export const SIMPLE_SPECS: Record<SimpleKey, NumberSpec> = {
  careerLengthWeeks: {
    label: 'Długość kariery, tygodnie',
    min: 1,
    max: LIMITS.maxWeeks,
    help: 'Ile tygodni trwa kariera.',
  },
  extraSituationChancePercent: {
    label: 'Szansa na dodatkową sytuację, %',
    min: 0,
    max: 100,
    help: 'Szansa, że w tygodniu będzie jedna sytuacja więcej.',
  },
  startingOdklejka: {
    label: 'Odklejka na starcie',
    min: ODKLEJKA_MIN,
    max: ODKLEJKA_MAX,
    help: 'Taka sama dla każdego punktu startu.',
  },
  bankruptcyLimit: {
    label: 'Limit bankructwa, zł',
    min: MONEY_MIN + 1,
    max: MONEY_MAX,
    help: 'Kariera kończy się, gdy kasa spadnie poniżej tej kwoty. Nie może być wyższy niż pieniądze któregokolwiek punktu startu.',
  },
  incomePerSubscription: {
    label: 'Przychód z jednej subskrypcji, zł',
    min: 0,
    max: MONEY_MAX,
    help: 'Liczony co tydzień.',
  },
  livingCosts: {
    label: 'Koszty życia, zł',
    min: 0,
    max: MONEY_MAX,
    help: 'Odejmowane co tydzień.',
  },
  baseGrowthPercent: {
    label: 'Bazowy wzrost subów, % tygodniowo',
    min: 0,
    max: 100,
    help: 'Procent subskrypcji, który dochodzi co tydzień.',
  },
  baseGrowthMinimum: {
    label: 'Bazowy wzrost subów, co najmniej',
    min: 0,
    max: SUBSCRIPTIONS_MAX,
    help: 'Tyle subów dochodzi co tydzień, nawet gdy procent da mniej.',
  },
  sponsorChancePercent: {
    label: 'Szansa na ofertę sponsora, %',
    min: 0,
    max: 100,
    help: 'W tygodniu, w którym sponsor może się pojawić.',
  },
  sponsorIntervalWeeks: {
    label: 'Sponsor co ile tygodni',
    min: 1,
    max: LIMITS.maxWeeks,
    help: 'Oferta może pojawić się w tygodniach, które są wielokrotnością tej liczby.',
  },
  sponsorDurationWeeks: {
    label: 'Czas umowy ze sponsorem, tygodnie',
    min: 1,
    max: LIMITS.maxWeeks,
    help: 'Tyle trwa przyjęty sponsor i jego cotygodniowe efekty.',
  },
  statusOfferRetryWeeks: {
    label: 'Ponowna oferta statusu po, tygodnie',
    min: 1,
    max: LIMITS.maxWeeks,
    help: 'Po tylu tygodniach wraca sytuacja z odrzuconą lub nieudaną ofertą statusu.',
  },
};

/** The fields of the form in the order of the screen, in groups. */
export const SIMPLE_GROUPS: readonly {
  title: string;
  keys: readonly SimpleKey[];
}[] = [
  {
    title: 'Przebieg kariery',
    keys: [
      'careerLengthWeeks',
      'extraSituationChancePercent',
      'startingOdklejka',
    ],
  },
  {
    title: 'Pieniądze',
    keys: ['bankruptcyLimit', 'incomePerSubscription', 'livingCosts'],
  },
  {
    title: 'Wzrost subskrypcji',
    keys: ['baseGrowthPercent', 'baseGrowthMinimum'],
  },
  {
    title: 'Sponsorzy i statusy',
    keys: [
      'sponsorChancePercent',
      'sponsorIntervalWeeks',
      'sponsorDurationWeeks',
      'statusOfferRetryWeeks',
    ],
  },
];

export const WEIGHT_LABELS: Record<WeightKey, string> = {
  subscription: 'Punkty za subskrypcję',
  money: 'Punkty za złotówkę kasy',
  equipmentLevel: 'Punkty za poziom sprzętu ponad pierwszy',
  week: 'Punkty za przeżyty tydzień',
};

export const MAX_LEVEL_SPEC: NumberSpec = {
  label: 'Najwyższy poziom sprzętu',
  min: 1,
  max: LIMITS.maxEquipmentLevel,
  help: 'Każdy z czterech przedmiotów ma poziomy od 1 do tego.',
};

const PRICE_SPEC = { min: 0, max: MONEY_MAX } as const;
const MODIFIER_SPEC = {
  min: -LIMITS.maxRollModifier,
  max: LIMITS.maxRollModifier,
} as const;

/** One starting point as typed: every number is text, so a half-typed one is fine. */
export interface StartingPointForm {
  /** Tells the rows apart for React while one is removed from the middle. */
  key: number;
  id: string;
  name: string;
  money: string;
  subscriptions: string;
  scoreMultiplierPercent: string;
  equipment: Record<EquipmentItem, string>;
}

export interface GameplayForm {
  numbers: Record<SimpleKey, string>;
  maxLevel: string;
  upgradePrices: string[];
  rollModifiers: string[];
  startingPoints: StartingPointForm[];
  scoreWeights: Record<WeightKey, string>;
  /** The key the next added starting point gets. */
  nextKey: number;
}

function startingPointForm(
  point: StartingPoint,
  key: number,
): StartingPointForm {
  return {
    key,
    id: point.id,
    name: point.name,
    money: String(point.money),
    subscriptions: String(point.subscriptions),
    scoreMultiplierPercent: String(point.scoreMultiplierPercent),
    equipment: Object.fromEntries(
      EQUIPMENT_ITEMS.map((item) => [item, String(point.equipment[item])]),
    ) as Record<EquipmentItem, string>,
  };
}

/** A starting point to be filled in: nothing of the others is copied. */
export function blankStartingPoint(key: number): StartingPointForm {
  return {
    key,
    id: '',
    name: '',
    money: '0',
    subscriptions: '0',
    scoreMultiplierPercent: '100',
    equipment: Object.fromEntries(
      EQUIPMENT_ITEMS.map((item) => [item, '1']),
    ) as Record<EquipmentItem, string>,
  };
}

export function toForm(settings: GameplaySettings): GameplayForm {
  return {
    numbers: Object.fromEntries(
      SIMPLE_KEYS.map((key) => [key, String(settings[key])]),
    ) as Record<SimpleKey, string>,
    maxLevel: String(settings.equipment.maxLevel),
    upgradePrices: settings.equipment.upgradePrices.map(String),
    rollModifiers: settings.equipment.rollModifiers.map(String),
    startingPoints: settings.startingPoints.map(startingPointForm),
    scoreWeights: Object.fromEntries(
      WEIGHT_KEYS.map((key) => [key, String(settings.scoreWeights[key])]),
    ) as Record<WeightKey, string>,
    nextKey: settings.startingPoints.length,
  };
}

/** What a failed check says by the path of the field in the request. */
export type Problems = Record<string, string>;

export type Checked = { settings: GameplaySettings } | { problems: Problems };

const STARTING_POINT_ID = /^[a-z][a-z0-9_]*$/;

export function nameProblem(name: string): string | null {
  const length = textLength(name);
  if (length === 0) return 'Wpisz nazwę.';
  if (length > LIMITS.nameMaxLength) {
    return `Za długa: najwyżej ${LIMITS.nameMaxLength} znaków.`;
  }
  return oneLineProblem(name) ?? placeholderProblem(name, 'none');
}

export function idProblem(id: string): string | null {
  if (id.length === 0) return 'Wpisz identyfikator.';
  if (id.length > LIMITS.idMaxLength) {
    return `Za długi: najwyżej ${LIMITS.idMaxLength} znaków.`;
  }
  return STARTING_POINT_ID.test(id)
    ? null
    : 'Małe litery bez polskich znaków, cyfry i _, od litery.';
}

/** How many levels the lists of the equipment have, or null while the maximum is wrong. */
export function levelCount(maxLevel: string): number | null {
  const level = parseWhole(maxLevel);
  return level !== null &&
    numberProblem(maxLevel, MAX_LEVEL_SPEC.min, MAX_LEVEL_SPEC.max) === null
    ? level
    : null;
}

/**
 * Checks the form the way the API does (docs/17-admin-settings.md), with a sentence in
 * Polish by the path of each wrong field. What needs the whole game (the highest possible
 * score) is left to the API. All wrong fields are named at once, not the first only.
 */
export function checkGameplay(form: GameplayForm): Checked {
  const problems: Problems = {};
  const check = (
    path: string,
    text: string,
    spec: Pick<NumberSpec, 'min' | 'max'>,
  ) => {
    const problem = numberProblem(text, spec.min, spec.max);
    if (problem) problems[path] = problem;
    return problem === null ? parseWhole(text) : null;
  };

  const numbers = {} as Record<SimpleKey, number>;
  for (const key of SIMPLE_KEYS) {
    const value = check(key, form.numbers[key], SIMPLE_SPECS[key]);
    if (value !== null) numbers[key] = value;
  }

  const levels = levelCount(form.maxLevel);
  const maxLevel = check('equipment.maxLevel', form.maxLevel, MAX_LEVEL_SPEC);
  const upgradePrices: number[] = [];
  const rollModifiers: number[] = [];
  if (levels !== null) {
    for (let index = 0; index < levels - 1; index += 1) {
      const price = check(
        `equipment.upgradePrices.${index}`,
        form.upgradePrices[index] ?? '',
        PRICE_SPEC,
      );
      if (price !== null) upgradePrices.push(price);
    }
    for (let index = 0; index < levels; index += 1) {
      const modifier = check(
        `equipment.rollModifiers.${index}`,
        form.rollModifiers[index] ?? '',
        MODIFIER_SPEC,
      );
      if (modifier !== null) rollModifiers.push(modifier);
    }
  }

  const { startingPoints } = form;
  if (
    startingPoints.length < 1 ||
    startingPoints.length > LIMITS.maxStartingPoints
  ) {
    problems['startingPoints'] =
      `Potrzebny jest od 1 do ${LIMITS.maxStartingPoints} punktów startu.`;
  }
  const points: StartingPoint[] = [];
  const moneys: { index: number; money: number }[] = [];
  const seenIds = new Map<string, number>();
  const seenNames = new Map<string, number>();
  startingPoints.forEach((point, index) => {
    const at = `startingPoints.${index}`;
    const id = point.id;
    const idIssue = idProblem(id);
    if (idIssue) problems[`${at}.id`] = idIssue;
    else if (seenIds.has(id)) {
      problems[`${at}.id`] =
        'Taki identyfikator już jest w innym punkcie startu.';
    }
    seenIds.set(id, index);
    const name = point.name.trim().normalize('NFC');
    const nameIssue = nameProblem(point.name);
    if (nameIssue) problems[`${at}.name`] = nameIssue;
    else if (seenNames.has(name.toLowerCase())) {
      problems[`${at}.name`] = 'Taka nazwa już jest w innym punkcie startu.';
    }
    seenNames.set(name.toLowerCase(), index);

    const money = check(`${at}.money`, point.money, {
      min: MONEY_MIN + 1,
      max: MONEY_MAX,
    });
    if (money !== null) moneys.push({ index, money });
    const subscriptions = check(`${at}.subscriptions`, point.subscriptions, {
      min: 0,
      max: SUBSCRIPTIONS_MAX,
    });
    const multiplier = check(
      `${at}.scoreMultiplierPercent`,
      point.scoreMultiplierPercent,
      { min: 1, max: LIMITS.maxScoreMultiplierPercent },
    );
    const equipment = {} as Record<EquipmentItem, number>;
    for (const item of EQUIPMENT_ITEMS) {
      const level = check(`${at}.equipment.${item}`, point.equipment[item], {
        min: 1,
        max: levels ?? LIMITS.maxEquipmentLevel,
      });
      if (level !== null) equipment[item] = level;
    }
    if (
      money !== null &&
      subscriptions !== null &&
      multiplier !== null &&
      Object.keys(equipment).length === EQUIPMENT_ITEMS.length &&
      !problems[`${at}.id`] &&
      !problems[`${at}.name`]
    ) {
      points.push({
        id,
        name,
        money,
        equipment,
        subscriptions,
        scoreMultiplierPercent: multiplier,
      });
    }
  });

  const weights = {} as Record<WeightKey, number>;
  for (const key of WEIGHT_KEYS) {
    const value = check(`scoreWeights.${key}`, form.scoreWeights[key], {
      min: 0,
      max: INT4_MAX,
    });
    if (value !== null) weights[key] = value;
  }

  // A limit above the money of a starting point would end that career in its first week.
  const limit = numbers.bankruptcyLimit;
  if (limit !== undefined && !problems['bankruptcyLimit']) {
    const poorest = moneys.find(({ money }) => money < limit);
    if (poorest) {
      problems['bankruptcyLimit'] =
        `Limit jest wyższy niż pieniądze punktu startu ${poorest.index + 1}: ta kariera kończyłaby się w pierwszym tygodniu.`;
    }
  }

  if (Object.keys(problems).length > 0) return { problems };
  return {
    settings: {
      ...numbers,
      equipment: {
        maxLevel: maxLevel ?? 1,
        upgradePrices,
        rollModifiers,
      },
      startingPoints: points,
      scoreWeights: weights,
    },
  };
}
