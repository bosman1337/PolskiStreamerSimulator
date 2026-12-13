import type { ScoreBreakdown } from '@pss/shared';
import type { Change } from './ChangeList';
import { formatMoney, formatNumber, formatPercent, plural } from './format';

/**
 * "Where the score comes from", line by line, the way the mockup writes it: what was
 * counted and how much each line is worth, the sum, and the starting point's multiplier.
 */
export function scoreRows(
  score: ScoreBreakdown,
  startingPointName: string,
): Change[] {
  const { subscriptions, money, equipment, weeks } = score;
  const times = (weight: number) =>
    weight === 1 ? '' : ` × ${formatNumber(weight)}`;
  const levels = `${formatNumber(equipment.value)} ${plural(equipment.value, 'poziom', 'poziomy', 'poziomów')}`;

  return [
    {
      label: `Subskrypcje, ${formatNumber(subscriptions.value)}${times(subscriptions.weight)}`,
      value: formatNumber(subscriptions.points),
    },
    {
      label:
        money.value > 0
          ? `Kasa, ${formatMoney(money.value)}${times(money.weight)}`
          : `Kasa, ${formatMoney(money.value)}, nic nie dodaje`,
      value: formatNumber(money.points),
    },
    {
      label: `Sprzęt, ${levels} ponad pierwszy${times(equipment.weight)}`,
      value: formatNumber(equipment.points),
    },
    {
      label: `Tygodnie, ${formatNumber(weeks.value)}${times(weeks.weight)}`,
      value: formatNumber(weeks.points),
    },
    { label: 'Razem', value: formatNumber(score.sum), total: true },
    {
      label: `Punkt startu: ${startingPointName}`,
      value: `× ${formatPercent(score.multiplierPercent / 100)}`,
    },
  ];
}
