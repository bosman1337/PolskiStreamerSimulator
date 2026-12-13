import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_SETTINGS_LIMITS,
  type Effect,
  type EffectKind,
  type EquipmentItem,
  type OutcomeEffect,
  type WeeklyEffect,
} from '@pss/shared';
import { plural } from '../text';

/** How an effect kind is called in the editor. */
export const EFFECT_KIND_LABELS: Record<EffectKind, string> = {
  money: 'Kasa, jednorazowo',
  subscriptions: 'Suby (liczba), jednorazowo',
  subscriptionsPercent: 'Suby (procent), jednorazowo',
  odklejka: 'Odklejka, jednorazowo',
  equipment: 'Poziom sprzętu',
  grantStatus: 'Nadaje status',
  endCareer: 'Koniec kariery',
  growth: 'Wzrost subów co tydzień (procent)',
  weeklyPayment: 'Kasa co tydzień',
};

export const ITEM_LABELS: Record<EquipmentItem, string> = {
  microphone: 'Mikrofon',
  camera: 'Kamera',
  computer: 'Komputer',
  monitor: 'Monitor',
};

/** The kinds of a status: weekly ones only (docs/16-admin-content.md). */
export const STATUS_EFFECT_KINDS: readonly EffectKind[] = [
  'weeklyPayment',
  'growth',
];

/** A weekly effect: the only kind a status may have. */
export function isWeeklyEffect(effect: Effect): effect is WeeklyEffect {
  return effect.kind === 'growth' || effect.kind === 'weeklyPayment';
}

/** The kinds of a sponsor: the whole catalog. */
export const SPONSOR_EFFECT_KINDS: readonly EffectKind[] = [
  'weeklyPayment',
  'growth',
  'money',
  'subscriptions',
  'subscriptionsPercent',
  'odklejka',
  'equipment',
  'grantStatus',
  'endCareer',
];

/**
 * An effect as the form holds it: every number is the text that was typed, so a
 * half-typed number is no problem. `value` is the amount, the percent or the levels,
 * whichever the kind has.
 */
export interface EffectDraft {
  kind: EffectKind;
  value: string;
  /** Only for the percent of subscriptions; empty is "no minimum". */
  minimum: string;
  item: EquipmentItem;
  statusId: string;
  /** Only for the weekly kinds of an outcome: how many weekly settlements they take part in. */
  weeks: string;
}

export function emptyDraft(kind: EffectKind): EffectDraft {
  return {
    kind,
    value: '',
    minimum: '',
    item: 'microphone',
    statusId: '',
    weeks: '',
  };
}

export function draftFromEffect(effect: Effect | OutcomeEffect): EffectDraft {
  const draft = {
    ...emptyDraft(effect.kind),
    weeks: 'weeks' in effect ? String(effect.weeks) : '',
  };
  switch (effect.kind) {
    case 'money':
    case 'subscriptions':
    case 'odklejka':
    case 'weeklyPayment':
      return { ...draft, value: String(effect.amount) };
    case 'subscriptionsPercent':
      return {
        ...draft,
        value: String(effect.percent),
        minimum: effect.minimum === null ? '' : String(effect.minimum),
      };
    case 'growth':
      return { ...draft, value: String(effect.percent) };
    case 'equipment':
      return { ...draft, item: effect.item, value: String(effect.levels) };
    case 'grantStatus':
      return { ...draft, statusId: effect.statusId };
    case 'endCareer':
      return draft;
  }
}

/** A whole number that is not 0 and at most `limit` either way; null otherwise. */
function nonZeroWhole(text: string, limit: number): number | null {
  const number = Number(text);
  if (text.trim() === '' || !Number.isInteger(number) || number === 0) {
    return null;
  }
  return Math.abs(number) <= limit ? number : null;
}

const { maxEffectAmount, maxEffectPercent, maxEquipmentLevels } =
  ADMIN_CONTENT_LIMITS;

function formatLimit(limit: number): string {
  return String(limit).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
}

/** The effect the draft describes, or what is wrong with it, in Polish. */
export function effectFromDraft(
  draft: EffectDraft,
): { effect: Effect } | { problem: string } {
  const amountProblem = `Wpisz liczbę całkowitą inną niż 0, do ${formatLimit(maxEffectAmount)} w obie strony.`;
  const percentProblem = `Wpisz procent jako liczbę całkowitą inną niż 0, do ${maxEffectPercent} w obie strony.`;

  switch (draft.kind) {
    case 'money':
    case 'subscriptions':
    case 'weeklyPayment': {
      const amount = nonZeroWhole(draft.value, maxEffectAmount);
      return amount === null
        ? { problem: amountProblem }
        : { effect: { kind: draft.kind, amount } };
    }
    case 'odklejka': {
      const amount = nonZeroWhole(draft.value, 100);
      return amount === null
        ? { problem: 'Wpisz liczbę całkowitą inną niż 0, od −100 do 100.' }
        : { effect: { kind: 'odklejka', amount } };
    }
    case 'growth': {
      const percent = nonZeroWhole(draft.value, maxEffectPercent);
      return percent === null
        ? { problem: percentProblem }
        : { effect: { kind: 'growth', percent } };
    }
    case 'subscriptionsPercent': {
      const percent = nonZeroWhole(draft.value, maxEffectPercent);
      if (percent === null) return { problem: percentProblem };
      const minimum =
        draft.minimum.trim() === '' ? null : Number(draft.minimum);
      if (
        minimum !== null &&
        (!Number.isInteger(minimum) || minimum < 0 || minimum > maxEffectAmount)
      ) {
        return {
          problem: `Minimum zostaw puste albo wpisz liczbę całkowitą od 0 do ${formatLimit(maxEffectAmount)}.`,
        };
      }
      return { effect: { kind: 'subscriptionsPercent', percent, minimum } };
    }
    case 'equipment': {
      const levels = nonZeroWhole(draft.value, maxEquipmentLevels);
      return levels === null
        ? {
            problem: `Wpisz liczbę poziomów inną niż 0, do ${maxEquipmentLevels} w obie strony.`,
          }
        : { effect: { kind: 'equipment', item: draft.item, levels } };
    }
    case 'grantStatus':
      return draft.statusId === ''
        ? { problem: 'Wybierz status.' }
        : { effect: { kind: 'grantStatus', statusId: draft.statusId } };
    case 'endCareer':
      return { effect: { kind: 'endCareer' } };
  }
}

const { maxWeeks } = ADMIN_SETTINGS_LIMITS;

/**
 * The effect of an outcome the draft describes, or what is wrong with it: the same as an
 * effect, and the weekly kinds also say for how many weeks they last.
 */
export function outcomeEffectFromDraft(
  draft: EffectDraft,
): { effect: OutcomeEffect } | { problem: string } {
  const checked = effectFromDraft(draft);
  if ('problem' in checked) return checked;
  const { effect } = checked;
  if (effect.kind !== 'growth' && effect.kind !== 'weeklyPayment') {
    return { effect };
  }
  const weeks = Number(draft.weeks);
  if (
    draft.weeks.trim() === '' ||
    !Number.isInteger(weeks) ||
    weeks < 1 ||
    weeks > maxWeeks
  ) {
    return {
      problem: `Wpisz liczbę tygodni jako liczbę całkowitą od 1 do ${maxWeeks}.`,
    };
  }
  return { effect: { ...effect, weeks } };
}

/** Whether an effect is a loss for the player (docs/21-admin-situations.md, "A negative effect"). */
export function isNegativeEffect(effect: Effect): boolean {
  switch (effect.kind) {
    case 'money':
    case 'subscriptions':
    case 'weeklyPayment':
      return effect.amount < 0;
    case 'subscriptionsPercent':
    case 'growth':
      return effect.percent < 0;
    case 'equipment':
      return effect.levels < 0;
    case 'endCareer':
      return true;
    case 'odklejka': // neither a gain nor a loss (docs/03-stats-and-dice.md)
    case 'grantStatus':
      return false;
  }
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `\u2212${Math.abs(value)}`;
}

/** An effect in a sentence, the way the game shows it: "+300 zł co tydzień". */
export function describeEffect(
  effect: Effect | OutcomeEffect,
  statusName: (id: string) => string = () => 'wybrany status',
): string {
  const text = describeKind(effect, statusName);
  return 'weeks' in effect
    ? `${text} przez ${effect.weeks} ${plural(effect.weeks, 'tydzień', 'tygodnie', 'tygodni')}`
    : text;
}

function describeKind(
  effect: Effect,
  statusName: (id: string) => string,
): string {
  switch (effect.kind) {
    case 'money':
      return `kasa ${signed(effect.amount)} zł`;
    case 'subscriptions':
      return `${signed(effect.amount)} subów`;
    case 'subscriptionsPercent': {
      const minimum =
        effect.minimum === null || effect.minimum === 0
          ? ''
          : `, co najmniej ${signed(effect.percent < 0 ? -effect.minimum : effect.minimum)}`;
      return `${signed(effect.percent)}% subów${minimum}`;
    }
    case 'odklejka':
      return `odklejka ${signed(effect.amount)}`;
    case 'equipment': {
      const count = Math.abs(effect.levels);
      return `${ITEM_LABELS[effect.item].toLowerCase()} ${signed(effect.levels)} ${plural(count, 'poziom', 'poziomy', 'poziomów')}`;
    }
    case 'grantStatus':
      return `status „${statusName(effect.statusId)}”`;
    case 'endCareer':
      return 'koniec kariery';
    case 'growth':
      return `wzrost subów ${signed(effect.percent)}% co tydzień`;
    case 'weeklyPayment':
      return `${signed(effect.amount)} zł co tydzień`;
  }
}

/** All the effects of a form turned into effects, or a problem for each row that is wrong. */
export function effectsFromDrafts(
  drafts: readonly EffectDraft[],
): { effects: Effect[] } | { problems: (string | null)[] } {
  return collect(drafts.map(effectFromDraft));
}

/** The same for the effects of an outcome, whose weekly kinds carry their weeks. */
export function outcomeEffectsFromDrafts(
  drafts: readonly EffectDraft[],
): { effects: OutcomeEffect[] } | { problems: (string | null)[] } {
  return collect(drafts.map(outcomeEffectFromDraft));
}

function collect<E>(
  results: ({ effect: E } | { problem: string })[],
): { effects: E[] } | { problems: (string | null)[] } {
  if (results.every((result) => 'effect' in result)) {
    return {
      effects: results.flatMap((result) =>
        'effect' in result ? [result.effect] : [],
      ),
    };
  }
  return {
    problems: results.map((result) =>
      'problem' in result ? result.problem : null,
    ),
  };
}
