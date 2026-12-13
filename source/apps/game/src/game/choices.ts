import {
  ODKLEJKA_MAX,
  ODKLEJKA_MIN,
  RESULT_TIERS,
  type CareerStats,
  type ChoiceLock,
  type ChoiceView,
} from '@pss/shared';
import type { ChoiceCardProps, TierRow } from '../ui';
import {
  describeEffects,
  effectsDirection,
  itemInSentence,
  SITUATION_TYPE_NAMES,
} from './effects';
import { formatMoney, signed } from './format';

/** The result tiers of the mockup: from the best to the worst. The API lists them the other way. */
const TIERS_BEST_FIRST = [...RESULT_TIERS].reverse();

function modifierText(modifier: number): string {
  return modifier === 0 ? 'nie daje bonusu' : `daje ${signed(modifier)}`;
}

function lockText(lock: ChoiceLock, stats: CareerStats): string {
  switch (lock.reason) {
    case 'odklejka': {
      const { from, to } = lock.required;
      const range =
        to >= ODKLEJKA_MAX
          ? `${from} lub więcej`
          : from <= ODKLEJKA_MIN
            ? `${to} lub mniej`
            : `od ${from} do ${to}`;
      return `Ten wybór wymaga odklejki ${range}, a masz ${stats.odklejka}.`;
    }
    case 'status':
      return `Ten wybór wymaga statusu „${lock.statusName}”.`;
    case 'money':
      return `Ten wybór kosztuje ${formatMoney(lock.cost)}, a masz ${formatMoney(stats.money)}.`;
  }
}

/** Why a choice cannot be taken, in words; undefined when it can. */
export function lockedReason(
  locks: readonly ChoiceLock[],
  stats: CareerStats,
): string | undefined {
  return locks.length === 0
    ? undefined
    : locks.map((lock) => lockText(lock, stats)).join(' ');
}

/**
 * What a choice card shows: every fact the player needs before choosing (the type of
 * the situation and what the item gives, the threshold, the chance, the cost) and what
 * each result does. `onChoose` is the player's answer.
 */
export function choiceCardProps(
  choice: ChoiceView,
  stats: CareerStats,
  onChoose: () => void,
): ChoiceCardProps {
  const lock = lockedReason(choice.locks, stats);
  const base = {
    title: choice.label,
    onChoose,
    ...(lock === undefined ? {} : { lockedReason: lock }),
  };

  if (choice.kind === 'noRoll') {
    const tiers: TierRow[] = [
      {
        kind: 'certain',
        direction: effectsDirection(choice.effects),
        effect: describeEffects(choice.effects),
      },
    ];
    return {
      ...base,
      facts: ['Bez rzutu', `Koszt ${formatMoney(choice.cost)}`],
      tiers,
      actionLabel: 'Wybieram bez rzutu',
      quiet: true,
    };
  }

  const { check } = choice;
  const tiers: TierRow[] = TIERS_BEST_FIRST.map((tier) => ({
    kind: tier,
    effect: describeEffects(choice.effects[tier]),
  }));
  return {
    ...base,
    facts: [
      `${SITUATION_TYPE_NAMES[check.situationType]}: ${itemInSentence(check.item)} ${modifierText(check.modifier)}`,
      `Próg ${check.threshold}`,
      `Szansa ${check.chancePercent}%`,
      `Koszt ${formatMoney(choice.cost)}`,
    ],
    tiers,
    actionLabel: 'Rzucam kością',
  };
}
