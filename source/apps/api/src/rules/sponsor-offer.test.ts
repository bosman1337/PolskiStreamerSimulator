import type { Sponsor } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { BYK, duelState } from '../../test/rules-fixtures.js';
import { careerAt } from '../../test/situation-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import { drawSponsorOffer } from './sponsor-offer.js';

const sponsor = (
  id: string,
  name: string,
  from: number,
  to: number,
): Sponsor => ({
  ...BYK,
  id,
  name,
  odklejka: { from, to },
});

const BYK_40_100 = sponsor('byk', 'Energetyk Byk', 40, 100);
const FOTELE = sponsor('fotele-kregoslup', 'Fotele Kręgosłup', 0, 60);
const VPN = sponsor('wypas-vpn', 'WypasVPN', 0, 30);
const SPONSORS = [BYK_40_100, FOTELE, VPN];

function offer(
  week: number,
  odklejka: number,
  script: number[],
  options: {
    sponsors?: Sponsor[];
    settings?: Partial<typeof DEFAULT_SETTINGS>;
  } = {},
) {
  const random = scriptedRandom(...script);
  const result = drawSponsorOffer(
    options.sponsors ?? SPONSORS,
    careerAt(week, odklejka),
    { ...DEFAULT_SETTINGS, ...options.settings },
    random,
  );
  random.assertDone();
  return result?.id ?? null;
}

describe('drawSponsorOffer (rul-5 table)', () => {
  it.each([
    [1, 4, 50, [75, 1], 'fotele-kregoslup'],
    [2, 4, 50, [76], null],
    [3, 4, 50, [1, 0], 'byk'],
    [4, 5, 50, [], null],
    [6, 12, 35, [10, 0], 'fotele-kregoslup'],
    [7, 12, 100, [10, 0], 'byk'],
    [8, 16, 30, [10, 1], 'wypas-vpn'],
    [9, 16, 40, [10, 0], 'byk'],
    [12, 52, 50, [10, 0], 'byk'],
  ])(
    '#%i: week %i, odklejka %i, script %j gives %s',
    (_n, week, odklejka, script, expected) => {
      expect(offer(week, odklejka, script)).toBe(expected);
    },
  );

  it('#5: no check while a sponsor is active, with no draw', () => {
    const random = scriptedRandom();

    expect(
      drawSponsorOffer(
        SPONSORS,
        { ...careerAt(8), activeSponsor: duelState.activeSponsor },
        DEFAULT_SETTINGS,
        random,
      ),
    ).toBeNull();
    expect(random.calls).toEqual([]);
  });

  it('#10: no sponsor matches: null after the chance draw', () => {
    expect(offer(4, 50, [10], { sponsors: [VPN] })).toBeNull();
  });

  it('#11: no sponsors at all', () => {
    expect(offer(4, 50, [10], { sponsors: [] })).toBeNull();
  });

  it('#13: a chance of 0 is one draw and nothing', () => {
    expect(
      offer(4, 50, [1], { settings: { sponsorChancePercent: 0 } }),
    ).toBeNull();
  });

  it('#14: a chance of 100 always offers when a sponsor matches', () => {
    expect(
      offer(4, 50, [100, 0], { settings: { sponsorChancePercent: 100 } }),
    ).toBe('byk');
  });

  it('#15: the interval is a setting: week 6 is a multiple of 3', () => {
    expect(
      offer(6, 50, [10, 0], { settings: { sponsorIntervalWeeks: 3 } }),
    ).toBe('byk');
  });

  it('draws the chance, then the sponsor from 0 to n - 1, even for one candidate', () => {
    const random = scriptedRandom(10, 0);

    drawSponsorOffer([BYK_40_100], careerAt(4, 90), DEFAULT_SETTINGS, random);

    expect(random.calls).toEqual([
      [1, 100],
      [0, 0],
    ]);
  });

  it.each([
    [
      'an ended career',
      { ...careerAt(4), endReason: 'endedByOutcome' as const },
    ],
    ['week 0', careerAt(0)],
    ['week 53', careerAt(53)],
  ])('refuses %s', (_name, state) => {
    expect(() =>
      drawSponsorOffer(SPONSORS, state, DEFAULT_SETTINGS, scriptedRandom()),
    ).toThrow(RangeError);
  });
});
