import type { Choice, Status } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import {
  duelState,
  PARTNER_NETWORK,
  STATUSES,
  withStats,
} from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { takeChoice, type ChoiceTurnInput } from './choice-turn.js';
import type { StoredSituation } from './step-record.js';

// Taking a choice with the state of the mockups' duel (microphone level 2: +1 to the roll).

const rolled = (overrides: Partial<Choice> = {}): Choice =>
  ({
    id: 'go',
    label: 'Przyjmujesz {{nazwa}}',
    cost: 0,
    requirements: { odklejka: null, statusId: null },
    kind: 'rolled',
    situationType: 'talking',
    threshold: 12,
    outcomes: {
      criticalFailure: {
        text: 'cf',
        effects: [{ kind: 'odklejka', amount: 9 }],
      },
      failure: { text: 'f', effects: [] },
      success: {
        text: 'Wygrywasz.',
        effects: [
          { kind: 'subscriptions', amount: 10 },
          { kind: 'grantStatus', statusId: PARTNER_NETWORK.id },
        ],
      },
      criticalSuccess: { text: 'cs', effects: [] },
    },
    ...overrides,
  }) as Choice;

const skip: Choice = {
  id: 'skip',
  label: 'Pomijasz',
  cost: 0,
  requirements: { odklejka: null, statusId: null },
  kind: 'noRoll',
  outcome: { text: 'Pominięte.', effects: [{ kind: 'endCareer' }] },
} as Choice;

const step = (choices: Choice[]): StoredSituation => ({
  kind: 'situation',
  extra: true,
  situation: { id: 'duel', text: 'x', choices },
  cast: { nazwa: 'Wąsaty_Dzik77' },
});

function input(
  choice: Choice,
  overrides: Partial<ChoiceTurnInput> = {},
): ChoiceTurnInput {
  return {
    state: duelState,
    settings: DEFAULT_SETTINGS,
    statuses: STATUSES,
    step: step([choice]),
    choice,
    nickname: 'Gracz',
    phrases: PHRASES,
    limits: LIMITS,
    random: scriptedRandom(),
    ...overrides,
  };
}

describe('takeChoice', () => {
  it('rolls the d20 first, applies the outcome of the tier and stores it as it was shown', () => {
    const random = scriptedRandom(11);

    const turn = takeChoice(input(rolled(), { random }));

    random.assertDone();
    expect(random.calls).toEqual([[1, 20]]);
    expect(turn.step).toEqual({
      kind: 'outcome',
      extra: true,
      cast: { nazwa: 'Wąsaty_Dzik77' },
      choice: { id: 'go', label: 'Przyjmujesz {{nazwa}}' },
      check: {
        situationType: 'talking',
        item: 'microphone',
        threshold: 12,
        modifier: 1,
        roll: 11,
        total: 12,
        tier: 'success',
      },
      text: 'Wygrywasz.',
      cost: 0,
      effects: [
        { kind: 'subscriptions', amount: 10 },
        {
          kind: 'grantStatus',
          statusId: PARTNER_NETWORK.id,
          statusName: PARTNER_NETWORK.name,
        },
      ],
      before: duelState.stats,
      after: { ...duelState.stats, subscriptions: 330 },
      ending: null,
    });
    expect(turn.state.stats.subscriptions).toBe(330);
    expect(turn.state.statusIds).toEqual([PARTNER_NETWORK.id]);
  });

  it('takes the names of a granted status from the step, and draws only the new ones', () => {
    const status: Status = {
      ...PARTNER_NETWORK,
      description: '{{nazwa}} i {{nazwa2}} Cię wspierają.',
    };
    // The d20, then the name of the status: the beginning, the ending and no number.
    const random = scriptedRandom(11, 2, 2, 100);

    const turn = takeChoice(
      input(rolled(), {
        random,
        statuses: new Map([[status.id, status]]),
      }),
    );

    random.assertDone();
    expect(turn.granted).toEqual([
      {
        statusId: status.id,
        cast: { nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' },
      },
    ]);
  });

  it('grants nothing and draws nothing more for a status that needs no names', () => {
    const random = scriptedRandom(11);
    const turn = takeChoice(input(rolled(), { random }));
    expect(turn.granted).toEqual([
      { statusId: PARTNER_NETWORK.id, cast: { nazwa: 'Wąsaty_Dzik77' } },
    ]);
  });

  it('does not grant a status the career already holds again', () => {
    const turn = takeChoice(
      input(rolled(), {
        random: scriptedRandom(11),
        state: { ...duelState, statusIds: [PARTNER_NETWORK.id] },
      }),
    );
    expect(turn.granted).toEqual([]);
  });

  it('pays the cost whatever the result', () => {
    const turn = takeChoice(
      input(rolled({ cost: 300 }), { random: scriptedRandom(2) }),
    );
    expect(turn.step).toMatchObject({
      cost: 300,
      check: { tier: 'failure' },
      before: { money: 1850 },
      after: { money: 1550 },
    });
  });

  it('draws nothing for a choice without a roll, and ends the career when an effect says so', () => {
    const random = scriptedRandom();
    const turn = takeChoice(input(skip, { random, step: step([skip]) }));
    expect(random.calls).toEqual([]);
    expect(turn.step).toMatchObject({
      check: null,
      text: 'Pominięte.',
      ending: 'endedByOutcome',
    });
    expect(turn.state.endReason).toBe('endedByOutcome');
  });

  it('ends the career in bankruptcy', () => {
    const broke = rolled({
      outcomes: {
        criticalFailure: { text: '', effects: [] },
        failure: { text: '', effects: [] },
        success: { text: '', effects: [{ kind: 'money', amount: -5000 }] },
        criticalSuccess: { text: '', effects: [] },
      },
    } as Partial<Choice>);
    const turn = takeChoice(input(broke, { random: scriptedRandom(11) }));
    expect(turn.step.ending).toBe('bankruptcy');
  });

  it('refuses a cost the money cannot pay: the endpoint checks that before', () => {
    expect(() =>
      takeChoice(
        input(rolled({ cost: 100 }), {
          state: withStats(duelState, { money: 50 }),
          random: scriptedRandom(11),
        }),
      ),
    ).toThrow(RangeError);
  });
});
