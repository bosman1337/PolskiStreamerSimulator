import type { Status } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  BYK,
  PARTNER_NETWORK,
  STATUSES,
  withStats,
} from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import { careerAt, DUEL } from '../../test/situation-fixtures.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { answerSponsor } from './sponsor-turn.js';
import type { StoredSponsorOffer } from './step-record.js';
import type { WeekInput } from './week-steps.js';

// Answering a sponsor offer (docs/05-career.md "Sponsors", docs/rules/rul-5-sponsor-offer.md).

const OFFER: StoredSponsorOffer = {
  kind: 'sponsorOffer',
  sponsor: {
    id: BYK.id,
    name: BYK.name,
    description: BYK.description,
    effects: BYK.effects,
  },
  cast: {},
};

function week(overrides: Partial<WeekInput> = {}): WeekInput {
  return {
    state: careerAt(4),
    settings: DEFAULT_SETTINGS,
    content: {
      situations: [DUEL],
      sponsors: [BYK],
      phrases: PHRASES,
      chatMessages: [],
    },
    limits: LIMITS,
    nickname: 'Wąsaty_Dzik77',
    history: [],
    random: scriptedRandom(),
    onChatFault: () => undefined,
    ...overrides,
  };
}

function answer(
  accept: boolean,
  overrides: Partial<WeekInput> = {},
  offer: StoredSponsorOffer = OFFER,
  statuses: ReadonlyMap<string, Status> = STATUSES,
) {
  return answerSponsor({
    week: week(overrides),
    statuses,
    step: offer,
    accept,
  });
}

describe('answerSponsor: declining', () => {
  it('leaves the career as it is and opens the situation of the week', () => {
    const random = scriptedRandom(0);

    const turn = answer(false, { random });

    random.assertDone();
    expect(turn.state).toEqual(careerAt(4));
    expect(turn.granted).toEqual([]);
    expect(turn.step).toMatchObject({
      kind: 'situation',
      extra: false,
      situation: { id: 'duel' },
    });
  });

  it('passes the week with its settlement alone when nothing is eligible', () => {
    const turn = answer(false, {
      content: {
        situations: [],
        sponsors: [BYK],
        phrases: PHRASES,
        chatMessages: [],
      },
    });

    expect(turn.step).toMatchObject({
      kind: 'betweenStreams',
      settlement: { week: 4 },
    });
  });
});

describe('answerSponsor: accepting', () => {
  it('applies the terms, makes the sponsor active for its duration and opens the situation', () => {
    const random = scriptedRandom(0);

    const turn = answer(true, { random });

    random.assertDone();
    expect(turn.state.activeSponsor).toEqual({
      sponsorId: 'byk',
      name: 'Energetyk Byk',
      weeksLeft: 4,
    });
    expect(turn.state.activeEffects).toEqual([
      {
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 4,
        source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
      },
    ]);
    expect(turn.state.stats.odklejka).toBe(55);
    expect(turn.step).toMatchObject({ kind: 'situation', extra: false });
  });

  it('makes no roll: the only draws are those of the situation', () => {
    const random = scriptedRandom(0);
    answer(true, { random });
    expect(random.calls).toEqual([[0, 0]]);
  });

  it('draws the names of a granted status that the offer lacks, before the situation', () => {
    const sponsor = {
      ...OFFER.sponsor,
      effects: [{ kind: 'grantStatus' as const, statusId: PARTNER_NETWORK.id }],
    };
    const status: Status = {
      ...PARTNER_NETWORK,
      description: '{{nazwa}} i {{nazwa2}} Cię wspierają.',
    };
    // The name of the status: the beginning, the ending and no number; then the situation.
    const random = scriptedRandom(2, 2, 100, 0);

    const turn = answer(
      true,
      { random },
      { ...OFFER, sponsor, cast: { nazwa: 'Szalony_Dzik' } },
      new Map([[status.id, status]]),
    );

    random.assertDone();
    expect(turn.granted).toEqual([
      {
        statusId: status.id,
        cast: { nazwa: 'Szalony_Dzik', nazwa2: 'Zgryźliwy_Bóbr' },
      },
    ]);
    expect(turn.state.statusIds).toEqual([status.id]);
  });

  it('lets the terms take money below 0 and checks bankruptcy right away', () => {
    const costly = {
      ...OFFER,
      sponsor: {
        ...OFFER.sponsor,
        effects: [{ kind: 'money' as const, amount: -2500 }],
      },
    };
    const random = scriptedRandom();

    const turn = answer(
      true,
      { state: withStats(careerAt(4), { money: 1000 }), random },
      costly,
    );

    // 1000 - 2500 = -1500, below the limit of -1000: the career ends with no situation drawn.
    expect(random.calls).toEqual([]);
    expect(turn.state.stats.money).toBe(-1500);
    expect(turn.state.endReason).toBe('bankruptcy');
    expect(turn.step).toEqual({
      kind: 'summary',
      endingText: null,
      cast: {},
      lastSettlement: null,
    });
  });

  it('allows money below 0 that stays above the limit, and goes on', () => {
    const costly = {
      ...OFFER,
      sponsor: {
        ...OFFER.sponsor,
        effects: [{ kind: 'money' as const, amount: -1500 }],
      },
    };

    const turn = answer(
      true,
      {
        state: withStats(careerAt(4), { money: 1000 }),
        random: scriptedRandom(0),
      },
      costly,
    );

    expect(turn.state.stats.money).toBe(-500);
    expect(turn.state.endReason).toBeNull();
    expect(turn.step.kind).toBe('situation');
  });

  it('goes to the summary when the terms end the career', () => {
    const fatal = {
      ...OFFER,
      sponsor: { ...OFFER.sponsor, effects: [{ kind: 'endCareer' as const }] },
    };

    const turn = answer(true, {}, fatal);

    expect(turn.state.endReason).toBe('endedByOutcome');
    expect(turn.step).toMatchObject({ kind: 'summary', lastSettlement: null });
  });

  it('refuses a second sponsor while one is active', () => {
    expect(() =>
      answer(true, {
        state: {
          ...careerAt(4),
          activeSponsor: { sponsorId: 'byk', name: 'Byk', weeksLeft: 2 },
        },
      }),
    ).toThrow(RangeError);
  });
});
