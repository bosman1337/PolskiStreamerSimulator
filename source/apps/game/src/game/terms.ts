import type { EffectView } from '@pss/shared';
import type { Change } from './ChangeList';
import { ITEM_NAMES } from './effects';
import { signed, signedMoney, weeksText } from './format';

/** One instant effect as a row of the terms: "Odklejka, od razu" and "+5". */
function instantRow(effect: EffectView): Change | null {
  switch (effect.kind) {
    case 'money':
      return { label: 'Kasa, od razu', value: signedMoney(effect.amount) };
    case 'subscriptions':
      return { label: 'Suby, od razu', value: signed(effect.amount) };
    case 'subscriptionsPercent': {
      const sign = effect.percent < 0 ? -1 : 1;
      const minimum =
        effect.minimum === null
          ? ''
          : `, co najmniej ${signed(sign * effect.minimum)}`;
      return {
        label: 'Suby, od razu',
        value: `${signed(effect.percent)}%${minimum}`,
      };
    }
    case 'odklejka':
      return { label: 'Odklejka, od razu', value: signed(effect.amount) };
    case 'equipment':
      return {
        label: `${ITEM_NAMES[effect.item]}, od razu`,
        value: `${signed(effect.levels)} poz.`,
      };
    case 'grantStatus':
      return { label: 'Status, od razu', value: effect.statusName };
    case 'endCareer':
      return { label: 'Koniec kariery', value: 'od razu' };
    case 'growth':
    case 'weeklyPayment':
      return null;
  }
}

/**
 * The full terms of a sponsor, row by row: what comes every week, how long, what
 * happens at once, and what the deal adds up to in money. The player sees every cost
 * before accepting.
 */
export function sponsorTerms(
  effects: readonly EffectView[],
  durationWeeks: number,
): Change[] {
  const rows: Change[] = [];
  let weeklyMoney = 0;
  let hasWeekly = false;

  for (const effect of effects) {
    if (effect.kind === 'weeklyPayment') {
      hasWeekly = true;
      weeklyMoney += effect.amount;
      rows.push({
        label: 'Kasa co tydzień',
        value: signedMoney(effect.amount),
      });
    } else if (effect.kind === 'growth') {
      hasWeekly = true;
      rows.push({
        label: 'Wzrost subów co tydzień',
        value: `${signed(effect.percent)}%`,
      });
    }
  }
  if (hasWeekly) {
    rows.push({ label: 'Czas trwania', value: weeksText(durationWeeks) });
  }
  for (const effect of effects) {
    const row = instantRow(effect);
    if (row) rows.push(row);
  }
  if (weeklyMoney !== 0) {
    rows.push({
      label: 'Razem z umowy',
      value: signedMoney(weeklyMoney * durationWeeks),
      total: true,
    });
  }
  return rows;
}

/** Whether the terms take money, so that accepting them may be a mistake. */
export function takesMoney(effects: readonly EffectView[]): boolean {
  return effects.some(
    (effect) =>
      (effect.kind === 'money' || effect.kind === 'weeklyPayment') &&
      effect.amount < 0,
  );
}
