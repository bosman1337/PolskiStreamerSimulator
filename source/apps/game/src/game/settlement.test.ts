import { describe, expect, it } from 'vitest';
import { betweenStreamsStep } from '../test/career';
import { settlementRows } from './settlement';

describe('settlementRows', () => {
  it('lists the settlement in the order it ran', () => {
    expect(settlementRows(betweenStreamsStep().settlement)).toEqual([
      { label: 'Przyrost subów, 2%', value: '364 → 371' },
      { label: 'Przychód z subów, 371 × 2 zł', value: '+742 zł' },
      { label: 'Sponsor: Energetyk Byk', value: '+300 zł' },
      { label: 'Koszty życia', value: '\u2212200 zł' },
      { label: 'Kasa', value: '1\u00a0850 → 2\u00a0692 zł', total: true },
    ]);
  });

  it('names the effects on growth, and every source of a payment', () => {
    const { settlement } = betweenStreamsStep();
    const rows = settlementRows({
      ...settlement,
      subscriptions: {
        ...settlement.subscriptions,
        basePercent: 2.5,
        effectsPercent: -50,
      },
      payments: [
        {
          source: { kind: 'status', statusId: 's', name: 'Celebryta' },
          amount: 100,
        },
        { source: { kind: 'outcome', week: 12 }, amount: -50 },
      ],
    });

    expect(rows[0]?.label).toBe('Przyrost subów, 2,5%, efekty \u221250%');
    expect(rows.slice(2, 4)).toEqual([
      { label: 'Status: Celebryta', value: '+100 zł' },
      { label: 'Skutek z tygodnia 12', value: '\u221250 zł' },
    ]);
  });
});
