import type { Choice, Status } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { PARTNER_NETWORK, STATUSES } from '../../test/rules-fixtures.js';
import { careerAt } from '../../test/situation-fixtures.js';
import { MASKED } from '../../test/text-fixtures.js';
import { ContentError, settleWeek } from '../rules/index.js';
import type { StoredStep } from './step-record.js';
import { renderCareer, type ViewInput } from './step-view.js';

// The CareerView the game draws, made from a career row and its stored step. The stored step
// holds templates; every text of the view is filled here, and masked when the request asks.

const NO_REQUIREMENTS = { odklejka: null, statusId: null };

function rolled(overrides: Partial<Choice> = {}): Choice {
  return {
    id: 'go',
    label: 'Odbierasz',
    cost: 0,
    requirements: NO_REQUIREMENTS,
    kind: 'rolled',
    situationType: 'talking',
    threshold: 12,
    outcomes: {
      criticalFailure: {
        text: 'cf',
        effects: [{ kind: 'money', amount: -300 }, { kind: 'endCareer' }],
      },
      failure: { text: 'f', effects: [] },
      success: {
        text: 's',
        effects: [{ kind: 'growth', percent: 50, weeks: 4 }],
      },
      criticalSuccess: {
        text: 'cs',
        effects: [{ kind: 'grantStatus', statusId: 'partner-network' }],
      },
    },
    ...overrides,
  } as Choice;
}

function view(step: StoredStep, overrides: Partial<ViewInput> = {}) {
  return renderCareer({
    career: {
      revision: 7,
      nickname: 'Wąsaty_Dzik77',
      gender: 'female',
      startingPointId: 'normal',
      settingsVersion: 3,
      state: careerAt(14, 35),
      ...overrides.career,
    },
    settings: DEFAULT_SETTINGS,
    step,
    statuses: STATUSES,
    statusCasts: new Map(),
    ranking: null,
    maskedWords: null,
    ...overrides,
  });
}

function situationStep(
  choices: Choice[],
  extra: { text?: string; cast?: Record<string, string> } = {},
): StoredStep {
  return {
    kind: 'situation',
    extra: false,
    situation: {
      id: 's1',
      text: extra.text ?? 'Dzwoni streamer.',
      choices,
    },
    cast: extra.cast ?? {},
    chat: [],
  };
}

describe('the career in the view', () => {
  it('shows the revision, the settings, the stats and the labelled starting point', () => {
    const result = view(situationStep([rolled()]));

    expect(result).toMatchObject({
      revision: 7,
      nickname: 'Wąsaty_Dzik77',
      gender: 'female',
      startingPoint: { id: 'normal', name: 'Odłożone z magazynu' },
      settingsVersion: 3,
      careerLengthWeeks: 52,
      maxEquipmentLevel: 5,
      week: 14,
      stats: careerAt(14, 35).stats,
      activeEffects: [],
      statuses: [],
      activeSponsor: null,
    });
  });

  it('shows a held status with its name, effects without an end and its own names', () => {
    const status: Status = {
      ...PARTNER_NETWORK,
      description: 'Wspiera cię {{nazwa}}.',
    };
    const result = view(situationStep([rolled()]), {
      career: {
        revision: 1,
        nickname: 'Gracz',
        gender: 'male',
        startingPointId: 'normal',
        settingsVersion: 1,
        state: careerAt(14, 35, ['partner-network']),
      },
      statuses: new Map([[status.id, status]]),
      statusCasts: new Map([['partner-network', { nazwa: 'Szalony_Dzik' }]]),
    });

    expect(result.statuses).toEqual([
      {
        id: 'partner-network',
        name: 'Sieć Partnerów Streamu',
        description: 'Wspiera cię Szalony_Dzik.',
        effects: [{ kind: 'weeklyPayment', amount: 150, weeks: null }],
      },
    ]);
  });
});

describe('a situation step', () => {
  it('fills the text and the labels with the names and the player', () => {
    const result = view(
      situationStep([rolled({ label: 'Przyjmij wyzwanie {{nazwa}}' })], {
        text: '{{nazwa}} wyzywa {{gracz}}, {{gracz:gotowy|gotowa}}?',
        cast: { nazwa: 'Szalony_Kabanos' },
      }),
    );

    expect(result.step).toMatchObject({
      kind: 'situation',
      extra: false,
      text: 'Szalony_Kabanos wyzywa Wąsaty_Dzik77, gotowa?',
      choices: [{ label: 'Przyjmij wyzwanie Szalony_Kabanos' }],
      chat: [],
    });
  });

  it('masks the listed words when streamer-friendly mode is on', () => {
    const result = view(
      situationStep([rolled({ label: 'Kabanos' })], {
        text: 'Streamer {{nazwa}} lubi kabanos.',
        cast: { nazwa: 'Wąsaty_Dzik' },
      }),
      { maskedWords: MASKED },
    );

    expect(result.step).toMatchObject({
      text: 'Streamer W********** lubi k******.',
      choices: [{ label: 'K******' }],
    });
  });

  it('shows what a rolled choice needs: the check and the effects of every tier', () => {
    const [choice] = (
      view(situationStep([rolled()])).step as { choices: unknown[] }
    ).choices;

    expect(choice).toEqual({
      id: 'go',
      kind: 'rolled',
      label: 'Odbierasz',
      cost: 0,
      locks: [],
      check: {
        situationType: 'talking',
        item: 'microphone',
        threshold: 12,
        modifier: 0,
        chancePercent: 45,
      },
      effects: {
        criticalFailure: [
          { kind: 'money', amount: -300 },
          { kind: 'endCareer' },
        ],
        failure: [],
        success: [{ kind: 'growth', percent: 50, weeks: 4 }],
        criticalSuccess: [
          {
            kind: 'grantStatus',
            statusId: 'partner-network',
            statusName: 'Sieć Partnerów Streamu',
          },
        ],
      },
    });
  });

  it('adds the roll modifier of the equipment the player has', () => {
    const state = careerAt(14, 35);
    state.stats.equipment.microphone = 3;

    const result = view(situationStep([rolled()]), {
      career: {
        revision: 1,
        nickname: 'x',
        gender: 'male',
        startingPointId: 'normal',
        settingsVersion: 1,
        state,
      },
    });

    const choices = (result.step as { choices: { check: object }[] }).choices;
    expect(choices[0]?.check).toMatchObject({ modifier: 2, chancePercent: 55 });
  });

  it('shows a choice without a roll with the effects of its single outcome', () => {
    const skip: Choice = {
      id: 'skip',
      label: 'Pomijasz',
      cost: 0,
      requirements: NO_REQUIREMENTS,
      kind: 'noRoll',
      outcome: {
        text: 'Pominięte.',
        effects: [{ kind: 'subscriptionsPercent', percent: -2, minimum: null }],
      },
    };

    const result = view(situationStep([skip]));

    expect(result.step).toMatchObject({
      choices: [
        {
          kind: 'noRoll',
          effects: [
            { kind: 'subscriptionsPercent', percent: -2, minimum: null },
          ],
        },
      ],
    });
  });

  it('never shows the text of an outcome before the choice is taken', () => {
    const json = JSON.stringify(view(situationStep([rolled()])));
    expect(json).not.toContain('"cf"');
    expect(json).not.toContain('"cs"');
  });

  describe('locks', () => {
    const locksOf = (choice: Choice, state = careerAt(14, 35)) => {
      const result = view(situationStep([choice]), {
        career: {
          revision: 1,
          nickname: 'x',
          gender: 'male',
          startingPointId: 'normal',
          settingsVersion: 1,
          state,
        },
      });
      return (result.step as { choices: { locks: unknown[] }[] }).choices[0]
        ?.locks;
    };

    it('has none for a choice the player can take', () => {
      expect(locksOf(rolled({ cost: 1000 }))).toEqual([]);
    });

    it('locks a choice that costs more than the money, and not one that costs exactly it', () => {
      expect(locksOf(rolled({ cost: 1001 }))).toEqual([
        { reason: 'money', cost: 1001 },
      ]);
      expect(locksOf(rolled({ cost: 1000 }))).toEqual([]);
    });

    it('never locks a choice that costs nothing, even in debt', () => {
      const state = careerAt(14, 35);
      state.stats.money = -400;
      expect(locksOf(rolled({ cost: 0 }), state)).toEqual([]);
    });

    it('locks a choice outside its odklejka range, both ends included', () => {
      const range = { odklejka: { from: 40, to: 60 }, statusId: null };
      expect(locksOf(rolled({ requirements: range }))).toEqual([
        { reason: 'odklejka', required: { from: 40, to: 60 } },
      ]);
      expect(
        locksOf(
          rolled({
            requirements: { ...range, odklejka: { from: 35, to: 60 } },
          }),
        ),
      ).toEqual([]);
      expect(
        locksOf(
          rolled({
            requirements: { ...range, odklejka: { from: 10, to: 35 } },
          }),
        ),
      ).toEqual([]);
    });

    it('locks a choice that needs a status the player does not hold, naming it', () => {
      const requirements = { odklejka: null, statusId: 'partner-network' };
      expect(locksOf(rolled({ requirements }))).toEqual([
        {
          reason: 'status',
          statusId: 'partner-network',
          statusName: 'Sieć Partnerów Streamu',
        },
      ]);
      expect(
        locksOf(
          rolled({ requirements }),
          careerAt(14, 35, ['partner-network']),
        ),
      ).toEqual([]);
    });

    it('lists every reason a choice is locked', () => {
      const choice = rolled({
        cost: 5000,
        requirements: {
          odklejka: { from: 90, to: 100 },
          statusId: 'partner-network',
        },
      });
      expect(
        locksOf(choice)?.map((lock) => (lock as { reason: string }).reason),
      ).toEqual(['odklejka', 'status', 'money']);
    });
  });
});

describe('a sponsor offer step', () => {
  it('shows the terms: the weekly effects last as long as the sponsor', () => {
    const result = view({
      kind: 'sponsorOffer',
      sponsor: {
        id: 'byk',
        name: 'Energetyk Byk',
        description: 'Napój dla {{nazwa}}.',
        effects: [
          { kind: 'weeklyPayment', amount: 300 },
          { kind: 'odklejka', amount: 5 },
        ],
      },
      cast: { nazwa: 'Szalony_Dzik' },
    });

    expect(result.step).toEqual({
      kind: 'sponsorOffer',
      sponsor: {
        id: 'byk',
        name: 'Energetyk Byk',
        description: 'Napój dla Szalony_Dzik.',
      },
      effects: [
        { kind: 'weeklyPayment', amount: 300, weeks: 4 },
        { kind: 'odklejka', amount: 5 },
      ],
      durationWeeks: 4,
    });
  });
});

describe('an outcome step', () => {
  it('fills its texts with the names of its situation', () => {
    const stats = careerAt(14, 35).stats;
    const result = view({
      kind: 'outcome',
      extra: false,
      cast: { nazwa: 'Szalony_Dzik' },
      choice: { id: 'go', label: 'Odbierasz od {{nazwa}}' },
      check: null,
      text: '{{nazwa}} dziękuje, {{gracz}}.',
      cost: 0,
      effects: [],
      before: stats,
      after: stats,
      ending: null,
      chat: [],
    });

    expect(result.step).toEqual({
      kind: 'outcome',
      choice: { id: 'go', label: 'Odbierasz od Szalony_Dzik' },
      check: null,
      text: 'Szalony_Dzik dziękuje, Wąsaty_Dzik77.',
      cost: 0,
      effects: [],
      before: stats,
      after: stats,
      ending: null,
      chat: [],
    });
  });
});

describe('a step between streams', () => {
  const settlement = settleWeek(careerAt(14, 35), DEFAULT_SETTINGS).settlement;

  function shopOf(money: number, levels: Record<string, number> = {}) {
    const state = careerAt(14, 35);
    state.stats.money = money;
    Object.assign(state.stats.equipment, levels);
    const result = view(
      { kind: 'betweenStreams', settlement },
      {
        career: {
          revision: 1,
          nickname: 'x',
          gender: 'male',
          startingPointId: 'normal',
          settingsVersion: 1,
          state,
        },
      },
    );
    expect(result.step).toMatchObject({ kind: 'betweenStreams', settlement });
    return (result.step as { shop: unknown[] }).shop;
  }

  it('offers the next level of each item with its modifier and price', () => {
    expect(shopOf(1000)).toEqual([
      {
        item: 'microphone',
        level: 1,
        rollModifier: 0,
        upgrade: { level: 2, rollModifier: 1, price: 500, affordable: true },
      },
      {
        item: 'camera',
        level: 1,
        rollModifier: 0,
        upgrade: { level: 2, rollModifier: 1, price: 500, affordable: true },
      },
      {
        item: 'computer',
        level: 1,
        rollModifier: 0,
        upgrade: { level: 2, rollModifier: 1, price: 500, affordable: true },
      },
      {
        item: 'monitor',
        level: 1,
        rollModifier: 0,
        upgrade: { level: 2, rollModifier: 1, price: 500, affordable: true },
      },
    ]);
  });

  it('says whether the player has the money, exactly the price being enough', () => {
    const upgrade = (money: number) =>
      (shopOf(money)[0] as { upgrade: { affordable: boolean } }).upgrade
        .affordable;
    expect(upgrade(500)).toBe(true);
    expect(upgrade(499)).toBe(false);
  });

  it('prices each level by its own step and offers nothing above the maximum level', () => {
    const shop = shopOf(100000, { microphone: 3, camera: 5 }) as {
      item: string;
      upgrade: { price: number; level: number } | null;
    }[];
    expect(shop[0]?.upgrade).toMatchObject({ level: 4, price: 4000 });
    expect(shop[1]?.upgrade).toBeNull();
  });
});

describe('a summary step', () => {
  const ended = (
    endReason: 'completed' | 'bankruptcy' | 'endedByOutcome',
    week: number,
  ) => ({
    career: {
      revision: 1,
      nickname: 'Wąsaty_Dzik77',
      gender: 'female' as const,
      startingPointId: 'normal',
      settingsVersion: 1,
      state: { ...careerAt(week, 35), endReason },
    },
  });

  it('works out the score and the weeks survived, and shows the ranking as not submitted', () => {
    const result = view(
      {
        kind: 'summary',
        endingText: '{{nazwa}} zgłasza kanał, {{gracz}}.',
        cast: { nazwa: 'Szalony_Dzik' },
        lastSettlement: null,
      },
      ended('endedByOutcome', 13),
    );

    // Ended at an outcome in week 13: 12 weeks survived. 100 subscriptions × 10 + 1000 zł +
    // no equipment above level 1 + 12 weeks × 100 = 3200, × 1.4 for the starting point.
    expect(result.step).toEqual({
      kind: 'summary',
      endReason: 'endedByOutcome',
      endingText: 'Szalony_Dzik zgłasza kanał, Wąsaty_Dzik77.',
      lastSettlement: null,
      weeksSurvived: 12,
      score: {
        subscriptions: { value: 100, weight: 10, points: 1000 },
        money: { value: 1000, weight: 1, points: 1000 },
        equipment: { value: 0, weight: 500, points: 0 },
        weeks: { value: 12, weight: 100, points: 1200 },
        sum: 3200,
        multiplierPercent: 140,
        total: 4480,
      },
      ranking: { submitted: false, suggestedNick: 'Wąsaty_Dzik77' },
    });
  });

  it('counts the week of a settlement that ended the career', () => {
    const settlement = settleWeek(
      careerAt(52, 35),
      DEFAULT_SETTINGS,
    ).settlement;
    const result = view(
      {
        kind: 'summary',
        endingText: null,
        cast: {},
        lastSettlement: settlement,
      },
      ended('completed', 52),
    );
    expect(result.step).toMatchObject({
      endReason: 'completed',
      endingText: null,
      lastSettlement: settlement,
      weeksSurvived: 52,
    });
  });

  it('shows the entry of a career that was submitted to the ranking', () => {
    const result = view(
      { kind: 'summary', endingText: null, cast: {}, lastSettlement: null },
      {
        ...ended('bankruptcy', 5),
        ranking: { entryId: 'e1', nick: 'Gracz', position: 4, removed: false },
      },
    );
    expect(result.step).toMatchObject({
      ranking: {
        submitted: true,
        entryId: 'e1',
        nick: 'Gracz',
        position: 4,
        removed: false,
      },
    });
  });

  it('is a bug on a career that has not ended', () => {
    expect(() =>
      view({
        kind: 'summary',
        endingText: null,
        cast: {},
        lastSettlement: null,
      }),
    ).toThrow('a summary step belongs to a career that has ended');
  });
});

describe('streamer-friendly mode', () => {
  // The listed words are kabanos, żubr and the stem dzik (docs/rules/rul-7-texts.md).
  const mask = (nickname: string) =>
    nickname[0] + '*'.repeat([...nickname].length - 1);

  const state = () => {
    const held = careerAt(14, 35, ['partner-network']);
    held.activeSponsor = {
      sponsorId: 'byk',
      name: 'Kabanos Cola',
      weeksLeft: 2,
    };
    held.activeEffects = [
      {
        effect: { kind: 'weeklyPayment', amount: 300 },
        weeksLeft: 2,
        source: { kind: 'sponsor', sponsorId: 'byk', name: 'Kabanos Cola' },
      },
      {
        effect: { kind: 'weeklyPayment', amount: 150 },
        weeksLeft: null,
        source: {
          kind: 'status',
          statusId: 'partner-network',
          name: 'Żubr Media',
        },
      },
    ];
    return held;
  };
  const statuses = new Map([
    [
      'partner-network',
      {
        ...PARTNER_NETWORK,
        name: 'Żubr Media',
        description: 'Zubr, żubr i kabanos.',
      },
    ],
  ]);
  const career = (nickname = 'Superkabanos') => ({
    revision: 1,
    nickname,
    gender: 'male' as const,
    startingPointId: 'normal',
    settingsVersion: 1,
    state: state(),
  });
  const masked = (step: StoredStep) =>
    view(step, { career: career(), statuses, maskedWords: MASKED });

  it('masks the nickname as a whole, wherever the listed word stands in it', () => {
    expect(masked(situationStep([rolled()])).nickname).toBe(
      mask('Superkabanos'),
    );
    expect(
      view(situationStep([rolled()]), {
        career: career('Zgryźliwy_Bóbr'),
        statuses,
        maskedWords: MASKED,
      }).nickname,
    ).toBe('Zgryźliwy_Bóbr');
  });

  it('leaves everything as it is when the mode is off', () => {
    const result = view(situationStep([rolled()]), {
      career: career(),
      statuses,
    });
    expect(result.nickname).toBe('Superkabanos');
    expect(result.statuses[0]?.name).toBe('Żubr Media');
    expect(result.activeSponsor?.name).toBe('Kabanos Cola');
  });

  it('masks the names of statuses, with their descriptions', () => {
    expect(masked(situationStep([rolled()])).statuses[0]).toMatchObject({
      name: 'Ż*** Media',
      description: 'Zubr, ż*** i k******.',
    });
  });

  it('masks the sponsor in the active sponsor and wherever an effect names its source', () => {
    const result = masked(situationStep([rolled()]));
    expect(result.activeSponsor?.name).toBe('K****** Cola');
    expect(result.activeEffects.map((active) => active.source)).toEqual([
      { kind: 'sponsor', sponsorId: 'byk', name: 'K****** Cola' },
      { kind: 'status', statusId: 'partner-network', name: 'Ż*** Media' },
    ]);
  });

  it('masks the name of a status in a lock and in a granted effect', () => {
    const locked = rolled({
      requirements: { odklejka: null, statusId: 'partner-network' },
    });
    const notHeld = { ...career(), state: { ...state(), statusIds: [] } };
    const step = view(situationStep([locked]), {
      career: notHeld,
      statuses,
      maskedWords: MASKED,
    }).step as {
      choices: { locks: unknown[]; effects: Record<string, unknown[]> }[];
    };
    expect(step.choices[0]?.locks).toEqual([
      {
        reason: 'status',
        statusId: 'partner-network',
        statusName: 'Ż*** Media',
      },
    ]);
    expect(step.choices[0]?.effects.criticalSuccess).toEqual([
      {
        kind: 'grantStatus',
        statusId: 'partner-network',
        statusName: 'Ż*** Media',
      },
    ]);
  });

  it('masks the sponsor of an offer and the starting point', () => {
    const offer = masked({
      kind: 'sponsorOffer',
      sponsor: {
        id: 'byk',
        name: 'Kabanos Cola',
        description: 'Napój kabanos.',
        effects: [],
      },
      cast: {},
    });
    expect(offer.step).toMatchObject({
      sponsor: { name: 'K****** Cola', description: 'Napój k******.' },
    });
    const point = view(situationStep([rolled()]), {
      settings: {
        ...DEFAULT_SETTINGS,
        startingPoints: [
          { ...DEFAULT_SETTINGS.startingPoints[1]!, name: 'Dzik na start' },
        ],
      },
      maskedWords: MASKED,
    });
    expect(point.startingPoint.name).toBe('D*** na start');
  });

  it('masks the sources named in a settlement and the status of a stored effect', () => {
    const settlement = {
      ...settleWeek(state(), DEFAULT_SETTINGS).settlement,
    };
    const between = masked({ kind: 'betweenStreams', settlement }).step as {
      settlement: { payments: { source: { name: string } }[] };
    };
    expect(between.settlement.payments.map((line) => line.source.name)).toEqual(
      ['K****** Cola', 'Ż*** Media'],
    );
  });

  it('masks the suggested nick of the ranking, so the screen shows no listed word', () => {
    const result = view(
      { kind: 'summary', endingText: null, cast: {}, lastSettlement: null },
      {
        career: { ...career(), state: { ...state(), endReason: 'bankruptcy' } },
        statuses,
        maskedWords: MASKED,
      },
    );
    expect(result.step).toMatchObject({
      ranking: { submitted: false, suggestedNick: mask('Superkabanos') },
    });
  });
});

describe('a held status whose text the content cannot fill', () => {
  it('is a ContentError that names the status, and not the player', () => {
    const status: Status = {
      ...PARTNER_NETWORK,
      description: 'Wspiera cię {{nazwa}}.',
    };
    const attempt = () =>
      view(situationStep([rolled()]), {
        career: {
          revision: 1,
          nickname: 'Wąsaty_Dzik77',
          gender: 'male',
          startingPointId: 'normal',
          settingsVersion: 1,
          state: careerAt(14, 35, ['partner-network']),
        },
        statuses: new Map([[status.id, status]]),
        statusCasts: new Map(),
      });

    expect(attempt).toThrow(ContentError);
    expect(attempt).toThrow(
      'status partner-network: the cast has no name for {{nazwa}}',
    );
    expect(attempt).not.toThrow(/Wąsaty/);
  });
});

describe('a status that does not exist', () => {
  it('is a bug, not a view without a name', () => {
    expect(() =>
      view(situationStep([rolled()]), { statuses: new Map() }),
    ).toThrow('the status partner-network does not exist');
  });
});

describe('a starting point that the settings do not have', () => {
  it('is a bug, not a view without a name', () => {
    expect(() =>
      view(situationStep([rolled()]), {
        career: {
          revision: 1,
          nickname: 'x',
          gender: 'male',
          startingPointId: 'vanished',
          settingsVersion: 4,
          state: careerAt(14, 35),
        },
      }),
    ).toThrow('the settings version 4 has no starting point vanished');
  });
});

it('is the same view for the same input', () => {
  const step = situationStep([rolled()], {
    text: '{{nazwa}}',
    cast: { nazwa: 'A_b' },
  });
  expect(view(step)).toEqual(view(step));
});

describe('the chat of a step (docs/19-chat.md)', () => {
  const lines = [
    {
      author: 'Kabanos_Dzik',
      text: 'Dasz radę, {{gracz}}! {{gracz:Poszedł|Poszła}}.',
    },
    { author: 'Zgryźliwy_Bóbr', text: 'to był kabanos' },
  ];
  const withChat = (kind: 'situation' | 'outcome') =>
    (kind === 'situation'
      ? { ...situationStep([rolled()]), chat: lines }
      : {
          kind: 'outcome',
          extra: false,
          cast: {},
          choice: { id: 'go', label: 'Odbierasz' },
          check: null,
          text: 'ok',
          cost: 0,
          effects: [],
          before: careerAt(14, 35).stats,
          after: careerAt(14, 35).stats,
          ending: null,
          chat: lines,
        }) as StoredStep;

  it.each(['situation', 'outcome'] as const)(
    'fills the nickname of the player and the forms of the gender into the lines of a %s',
    (kind) => {
      const { step } = view(withChat(kind));

      expect(step).toMatchObject({
        chat: [
          {
            author: 'Kabanos_Dzik',
            text: 'Dasz radę, Wąsaty_Dzik77! Poszła.',
          },
          { author: 'Zgryźliwy_Bóbr', text: 'to był kabanos' },
        ],
      });
    },
  );

  it.each(['situation', 'outcome'] as const)(
    'masks the lines of a %s when the request asks: the text word by word, the viewer as a nickname',
    (kind) => {
      const { step } = view(withChat(kind), { maskedWords: MASKED });

      expect(step).toMatchObject({
        chat: [
          {
            author: 'K' + '*'.repeat(11),
            text: 'Dasz radę, W' + '*'.repeat(12) + '! Poszła.',
          },
          { author: 'Zgryźliwy_Bóbr', text: 'to był k******' },
        ],
      });
    },
  );

  it('shows no chat for a step that has none', () => {
    expect(view(situationStep([rolled()])).step).toMatchObject({ chat: [] });
  });

  it('is a ContentError for a stored line that holds a name the cast lacks', () => {
    const step = {
      ...situationStep([rolled()]),
      chat: [{ author: 'a_b', text: '{{nazwa}}' }],
    } as StoredStep;
    expect(() => view(step)).toThrow(ContentError);
  });
});
