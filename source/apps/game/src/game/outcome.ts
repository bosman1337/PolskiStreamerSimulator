import {
  EQUIPMENT_ITEMS,
  type CheckResult,
  type OutcomeStep,
} from '@pss/shared';
import { itemInSentence, ITEM_NAMES } from './effects';
import { formatMoney, formatNumber, signed, signedMoney } from './format';

/** "15 na kości + 3 za komputer = 18, próg 16". */
export function rollMath(check: CheckResult): string {
  const item = itemInSentence(check.item);
  const { modifier, roll, total, threshold } = check;
  if (modifier === 0) return `${roll} na kości, próg ${threshold}`;
  const sign = modifier > 0 ? '+' : '\u2212';
  return `${roll} na kości ${sign} ${Math.abs(modifier)} za ${item} = ${total}, próg ${threshold}`;
}

export type Change = { label: string; value: string };

function stat(
  label: string,
  before: number,
  after: number,
  format: (value: number) => string,
): Change {
  return {
    label,
    value:
      before === after ? 'bez zmian' : `${format(before)} → ${format(after)}`,
  };
}

/**
 * "What changed": subscribers, money and odklejka always (a stat that stayed says so),
 * the cost of the choice when it had one, and an equipment item only when it moved.
 */
export function changesOf(step: OutcomeStep): Change[] {
  const { before, after, cost } = step;
  const changes: Change[] = [
    stat(
      'Subskrypcje',
      before.subscriptions,
      after.subscriptions,
      formatNumber,
    ),
    stat('Kasa', before.money, after.money, formatMoney),
    stat('Odklejka', before.odklejka, after.odklejka, formatNumber),
  ];
  if (cost > 0) {
    changes.splice(2, 0, {
      label: 'Koszt wyboru',
      value: signedMoney(-cost),
    });
  }
  for (const item of EQUIPMENT_ITEMS) {
    const was = before.equipment[item];
    const now = after.equipment[item];
    if (was !== now) {
      changes.push({
        label: ITEM_NAMES[item],
        value: `${was} → ${now} (${signed(now - was)})`,
      });
    }
  }
  return changes;
}
