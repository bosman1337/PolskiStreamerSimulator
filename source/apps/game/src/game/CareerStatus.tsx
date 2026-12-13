import type { CareerView } from '@pss/shared';
import { Equipment, OdklejkaMeter, Panel, Stat, StatList } from '../ui';
import { describeActiveEffect, ITEM_NAMES } from './effects';
import { formatMoney, formatNumber, weeksText } from './format';

const ITEM_ORDER = ['microphone', 'camera', 'computer', 'monitor'] as const;

/**
 * The player's numbers: subscribers, money, odklejka, the equipment, and what lasts
 * (the sponsor, running weekly effects, held statuses). The same block heads the
 * situation and the outcome.
 */
export function CareerStatus({ career }: { career: CareerView }) {
  const { stats, activeEffects, activeSponsor, statuses } = career;
  const lasting = [
    ...(activeSponsor
      ? [
          `Sponsor: ${activeSponsor.name}, jeszcze ${weeksText(activeSponsor.weeksLeft)}`,
        ]
      : []),
    ...activeEffects.map(describeActiveEffect),
    ...statuses.map(({ name }) => `Status: ${name}`),
  ];

  return (
    <>
      <StatList>
        <Stat label="Subskrypcje" value={formatNumber(stats.subscriptions)} />
        <Stat label="Kasa" value={formatMoney(stats.money)} />
        <OdklejkaMeter value={stats.odklejka} />
      </StatList>
      <Panel>
        <Equipment
          max={career.maxEquipmentLevel}
          items={ITEM_ORDER.map((item) => ({
            name: ITEM_NAMES[item],
            level: stats.equipment[item],
          }))}
        />
        {lasting.length > 0 && (
          <ul className="pss-lasting" aria-label="Co trwa">
            {lasting.map((text, index) => (
              <li key={`${index}-${text}`}>{text}</li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
