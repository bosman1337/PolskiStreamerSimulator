import { describe, expect, it } from 'vitest';
import { sponsorOfferStep } from '../test/career';
import { sponsorTerms, takesMoney } from './terms';

describe('sponsorTerms', () => {
  it('lists the weekly money, the duration, what happens at once and the total', () => {
    const { effects, durationWeeks } = sponsorOfferStep();

    expect(sponsorTerms(effects, durationWeeks)).toEqual([
      { label: 'Kasa co tydzień', value: '+300 zł' },
      { label: 'Czas trwania', value: '4 tygodnie' },
      { label: 'Odklejka, od razu', value: '+5' },
      { label: 'Razem z umowy', value: '+1\u00a0200 zł', total: true },
    ]);
  });

  it('writes every other kind of effect', () => {
    expect(
      sponsorTerms(
        [
          { kind: 'growth', percent: -30, weeks: 4 },
          { kind: 'money', amount: -500 },
          { kind: 'subscriptions', amount: 40 },
          { kind: 'subscriptionsPercent', percent: 8, minimum: 10 },
          { kind: 'subscriptionsPercent', percent: -5, minimum: null },
          { kind: 'equipment', item: 'camera', levels: -1 },
          { kind: 'grantStatus', statusId: 's', statusName: 'Reklamiarz' },
          { kind: 'endCareer' },
        ],
        4,
      ),
    ).toEqual([
      { label: 'Wzrost subów co tydzień', value: '\u221230%' },
      { label: 'Czas trwania', value: '4 tygodnie' },
      { label: 'Kasa, od razu', value: '\u2212500 zł' },
      { label: 'Suby, od razu', value: '+40' },
      { label: 'Suby, od razu', value: '+8%, co najmniej +10' },
      { label: 'Suby, od razu', value: '\u22125%' },
      { label: 'Kamera, od razu', value: '\u22121 poz.' },
      { label: 'Status, od razu', value: 'Reklamiarz' },
      { label: 'Koniec kariery', value: 'od razu' },
    ]);
  });

  it('has no duration and no total without a weekly effect', () => {
    expect(sponsorTerms([{ kind: 'odklejka', amount: 5 }], 4)).toEqual([
      { label: 'Odklejka, od razu', value: '+5' },
    ]);
  });

  it('adds weekly costs into a negative total', () => {
    const rows = sponsorTerms(
      [{ kind: 'weeklyPayment', amount: -100, weeks: 3 }],
      3,
    );

    expect(rows.at(-1)).toEqual({
      label: 'Razem z umowy',
      value: '\u2212300 zł',
      total: true,
    });
  });
});

describe('takesMoney', () => {
  it('is true for a cost at once or every week, false otherwise', () => {
    expect(takesMoney([{ kind: 'money', amount: -1 }])).toBe(true);
    expect(takesMoney([{ kind: 'weeklyPayment', amount: -1, weeks: 4 }])).toBe(
      true,
    );
    expect(takesMoney([{ kind: 'money', amount: 10 }])).toBe(false);
    expect(takesMoney([{ kind: 'odklejka', amount: -5 }])).toBe(false);
  });
});
