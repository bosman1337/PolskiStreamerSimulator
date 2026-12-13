import {
  MONEY_MAX,
  MONEY_MIN,
  ODKLEJKA_MAX,
  ODKLEJKA_MIN,
  SUBSCRIPTIONS_MAX,
  type ActiveEffect,
  type CareerState,
  type Duration,
  type EffectSource,
  type GameplaySettings,
  type OutcomeEffect,
  type Sponsor,
  type SponsorEffect,
  type Status,
  type StatusId,
  type WeeklyEffect,
} from '@pss/shared';
import { percentOfRoundedDown } from './percent.js';

// The effects of docs/rules/rul-2-effects.md. Every function returns a new state and leaves its
// argument alone. The limits are applied here, not by the types: equipment from level 1 to the
// maximum level, odklejka 0-100, subscriptions 0 to SUBSCRIPTIONS_MAX, money MONEY_MIN to
// MONEY_MAX. The bankruptcy check ends the career long before the lower limit of money.

type Statuses = ReadonlyMap<StatusId, Status>;

/**
 * The one-off change of subscriptions by a percentage, before the limit at 0: the percentage
 * rounded down (+14% of 320 is +44, -5% of 330 is -17), but at least `minimum` in the direction
 * of the percentage. A percentage of 0 changes nothing. The caller applies the limit, so the
 * function also serves views, such as the editor's averages.
 */
export function subscriptionsPercentChange(
  subscriptions: number,
  percent: number,
  minimum: number | null,
): number {
  if (minimum !== null && minimum < 0) {
    throw new RangeError(
      `the minimum of a percentage is a size, not ${minimum}`,
    );
  }
  const change = percentOfRoundedDown(subscriptions, percent);
  if (minimum === null || percent === 0) return change;
  return percent > 0 ? Math.max(change, minimum) : Math.min(change, -minimum);
}

/**
 * Pays the cost of a choice. A choice with a cost needs the money for it; a free choice can be
 * taken at any money, below 0 too, so the player can always act (docs/02-core-loop.md).
 */
export function payChoiceCost(state: CareerState, cost: number): CareerState {
  if (cost < 0 || (cost > 0 && cost > state.stats.money)) {
    throw new RangeError(
      `a cost of ${cost} cannot be paid with ${state.stats.money}`,
    );
  }
  return withStats(state, { money: state.stats.money - cost });
}

/**
 * Applies the effects of the outcome of a choice, in order. After the last one an `endCareer`
 * effect ends the career as `endedByOutcome`, otherwise the bankruptcy check runs.
 */
export function applyOutcome(
  state: CareerState,
  effects: readonly OutcomeEffect[],
  statuses: Statuses,
  settings: GameplaySettings,
): CareerState {
  assertGoing(state);
  const source: EffectSource = { kind: 'outcome', week: state.week };
  return applyEffects(state, effects, statuses, settings, (effect) => {
    const { weeks, ...weekly } = effect;
    if (weeks === undefined || !Number.isInteger(weeks) || weeks < 1) {
      throw new RangeError(
        `a weekly effect of an outcome lasts 1 week or more, not ${weeks}`,
      );
    }
    return { effect: weekly, weeksLeft: weeks, source };
  });
}

/**
 * Accepts the offer of a sponsor: no roll. Its effects apply like an outcome's, its weekly
 * effects last `sponsorDurationWeeks`, and it becomes the active sponsor for as long.
 */
export function acceptSponsor(
  state: CareerState,
  sponsor: Pick<Sponsor, 'id' | 'name' | 'effects'>,
  statuses: Statuses,
  settings: GameplaySettings,
): CareerState {
  assertGoing(state);
  if (state.activeSponsor !== null) {
    throw new RangeError('a sponsor is already active');
  }
  const duration = settings.sponsorDurationWeeks;
  const source: EffectSource = {
    kind: 'sponsor',
    sponsorId: sponsor.id,
    name: sponsor.name,
  };
  const applied = applyEffects(
    state,
    sponsor.effects,
    statuses,
    settings,
    (effect) => ({ effect, weeksLeft: duration, source }),
  );
  return {
    ...applied,
    activeSponsor: {
      sponsorId: sponsor.id,
      name: sponsor.name,
      weeksLeft: duration,
    },
  };
}

/**
 * Ends the career with bankruptcy when money is below the limit. Money equal to the limit is not
 * below it. A career that has ended keeps its reason.
 */
export function checkBankruptcy(
  state: CareerState,
  settings: Pick<GameplaySettings, 'bankruptcyLimit'>,
): CareerState {
  if (
    state.endReason !== null ||
    state.stats.money >= settings.bankruptcyLimit
  ) {
    return state;
  }
  return { ...state, endReason: 'bankruptcy' };
}

function assertGoing(state: CareerState): void {
  if (state.endReason !== null) {
    throw new RangeError(`the career has ended (${state.endReason})`);
  }
}

function applyEffects(
  start: CareerState,
  effects: readonly (OutcomeEffect | SponsorEffect)[],
  statuses: Statuses,
  settings: GameplaySettings,
  activate: (effect: WeeklyEffect & Partial<Duration>) => ActiveEffect,
): CareerState {
  let state = start;
  let ends = false;
  for (const effect of effects) {
    switch (effect.kind) {
      case 'endCareer':
        ends = true;
        break;
      case 'growth':
      case 'weeklyPayment':
        state = {
          ...state,
          activeEffects: [...state.activeEffects, activate(effect)],
        };
        break;
      default:
        state = applyInstant(state, effect, statuses, settings);
    }
  }
  return ends
    ? { ...state, endReason: 'endedByOutcome' }
    : checkBankruptcy(state, settings);
}

type InstantStep = Exclude<
  OutcomeEffect | SponsorEffect,
  { kind: 'endCareer' | 'growth' | 'weeklyPayment' }
>;

function applyInstant(
  state: CareerState,
  effect: InstantStep,
  statuses: Statuses,
  settings: GameplaySettings,
): CareerState {
  const { stats } = state;
  switch (effect.kind) {
    case 'money':
      return withStats(state, {
        money: clamp(stats.money + effect.amount, MONEY_MIN, MONEY_MAX),
      });
    case 'subscriptions':
      return withStats(state, {
        subscriptions: clamp(
          stats.subscriptions + effect.amount,
          0,
          SUBSCRIPTIONS_MAX,
        ),
      });
    case 'subscriptionsPercent':
      return withStats(state, {
        subscriptions: clamp(
          stats.subscriptions +
            subscriptionsPercentChange(
              stats.subscriptions,
              effect.percent,
              effect.minimum,
            ),
          0,
          SUBSCRIPTIONS_MAX,
        ),
      });
    case 'odklejka':
      return withStats(state, {
        odklejka: clamp(
          stats.odklejka + effect.amount,
          ODKLEJKA_MIN,
          ODKLEJKA_MAX,
        ),
      });
    case 'equipment':
      return withStats(state, {
        equipment: {
          ...stats.equipment,
          [effect.item]: clamp(
            stats.equipment[effect.item] + effect.levels,
            1,
            settings.equipment.maxLevel,
          ),
        },
      });
    case 'grantStatus':
      return grantStatus(state, effect.statusId, statuses);
  }
}

/**
 * A status is held until the career ends. Its effects are copied into the career with the
 * status name, so a later edit of the status changes nothing. Granting a held status changes
 * nothing.
 */
function grantStatus(
  state: CareerState,
  statusId: StatusId,
  statuses: Statuses,
): CareerState {
  if (state.statusIds.includes(statusId)) return state;
  const status = statuses.get(statusId);
  if (status === undefined) {
    throw new Error(`unknown status ${statusId}`);
  }
  const source: EffectSource = {
    kind: 'status',
    statusId,
    name: status.name,
  };
  return {
    ...state,
    statusIds: [...state.statusIds, statusId],
    activeEffects: [
      ...state.activeEffects,
      ...status.effects.map((effect) => ({
        effect: { ...effect },
        weeksLeft: null,
        source,
      })),
    ],
  };
}

function withStats(
  state: CareerState,
  stats: Partial<CareerState['stats']>,
): CareerState {
  return { ...state, stats: { ...state.stats, ...stats } };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
