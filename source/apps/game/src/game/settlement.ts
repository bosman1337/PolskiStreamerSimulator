import type { WeeklySettlement } from '@pss/shared';
import type { Change } from './ChangeList';
import { describeSource } from './effects';
import {
  formatMoney,
  formatNumber,
  formatPercent,
  signed,
  signedMoney,
} from './format';

/**
 * The weekly settlement, row by row and in the order it was done: subscribers grow,
 * the income, the payments, the living costs, and the money after it all.
 */
export function settlementRows(settlement: WeeklySettlement): Change[] {
  const { subscriptions, payments } = settlement;
  const effects =
    subscriptions.effectsPercent === 0
      ? ''
      : `, efekty ${signed(subscriptions.effectsPercent)}%`;

  return [
    {
      label: `Przyrost subów, ${formatPercent(subscriptions.basePercent)}%${effects}`,
      value: `${formatNumber(subscriptions.before)} → ${formatNumber(subscriptions.after)}`,
    },
    {
      label: `Przychód z subów, ${formatNumber(subscriptions.after)} × ${formatMoney(settlement.incomePerSubscription)}`,
      value: signedMoney(settlement.subscriptionIncome),
    },
    ...payments.map(({ source, amount }) => ({
      label: describeSource(source),
      value: signedMoney(amount),
    })),
    { label: 'Koszty życia', value: signedMoney(-settlement.livingCosts) },
    {
      label: 'Kasa',
      value: `${formatNumber(settlement.money.before)} → ${formatMoney(settlement.money.after)}`,
      total: true,
    },
  ];
}
