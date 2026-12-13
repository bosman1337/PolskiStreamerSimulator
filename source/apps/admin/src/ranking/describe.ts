import type {
  CareerStats,
  CheckResult,
  EffectView,
  EquipmentItem,
} from '@pss/shared';
import { describeEffect } from '../content/effects';
import { TIER_LABELS, TYPE_NAMES } from '../situations/labels';
import { ITEM_LABELS } from '../content/effects';

const MINUS = '\u2212';

export function money(amount: number): string {
  return `${amount.toLocaleString('pl-PL')} zł`;
}

/** The numbers of a career in one line. */
export function statsText(stats: CareerStats): string {
  const gear = (Object.keys(ITEM_LABELS) as EquipmentItem[])
    .map(
      (item) => `${ITEM_LABELS[item].toLowerCase()} ${stats.equipment[item]}`,
    )
    .join(', ');
  return `kasa ${money(stats.money)}, suby ${stats.subscriptions.toLocaleString('pl-PL')}, odklejka ${stats.odklejka}, ${gear}`;
}

/** One effect as the player saw it. A weekly effect of a status has no end (`weeks` null). */
export function effectViewText(effect: EffectView): string {
  if (effect.kind === 'grantStatus') return `status „${effect.statusName}”`;
  if (effect.kind === 'growth' && effect.weeks === null) {
    return `${describeEffect({ kind: 'growth', percent: effect.percent })} do końca kariery`;
  }
  if (effect.kind === 'weeklyPayment' && effect.weeks === null) {
    return `${describeEffect({ kind: 'weeklyPayment', amount: effect.amount })} do końca kariery`;
  }
  return describeEffect(effect);
}

/** The roll of a choice: "20 + 3 = 23 przeciw 16: sukces (Granie, komputer)". */
export function checkText(check: CheckResult): string {
  const modifier =
    check.modifier < 0
      ? `${MINUS} ${Math.abs(check.modifier)}`
      : `+ ${check.modifier}`;
  return `rzut ${check.roll} ${modifier} = ${check.total} przeciw ${check.threshold}: ${TIER_LABELS[check.tier]} (${TYPE_NAMES[check.situationType]}, ${ITEM_LABELS[check.item].toLowerCase()})`;
}
