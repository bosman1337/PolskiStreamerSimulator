import type { ChatMessage, Choice, Status } from '@pss/shared';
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
  chat: [],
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
    chatMessages: [],
    limits: LIMITS,
    random: scriptedRandom(),
    onChatFault: () => undefined,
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
      chat: [],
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

describe('takeChoice, the chat of the outcome (docs/19-chat.md)', () => {
  const chat = (
    id: string,
    moment: ChatMessage['moment'] = 'any',
    from = 0,
    to = 100,
    text = `tekst ${id}`,
  ): ChatMessage => ({ id, text, odklejka: { from, to }, moment });

  it('draws the chat after the d20 and the names of a granted status', () => {
    const status: Status = {
      ...PARTNER_NETWORK,
      description: '{{nazwa}} i {{nazwa2}} Cię wspierają.',
    };
    // The d20 (a success), the name of the status, then the chat: the message among the two
    // that fit a success and its viewer, then the other message and its viewer.
    const random = scriptedRandom(11, 2, 2, 100, 1, 0, 0, 26, 0, 1, 1, 26);

    const turn = takeChoice(
      input(rolled(), {
        random,
        statuses: new Map([[status.id, status]]),
        chatMessages: [
          chat('any'),
          chat('later', 'failure'),
          chat('success', 'success'),
        ],
      }),
    );

    random.assertDone();
    expect(turn.step.chat).toEqual([
      { author: 'Szalony_Kabanos', text: 'tekst success' },
      { author: 'Wąsaty_Dzik', text: 'tekst any' },
    ]);
  });

  it('reacts to the odklejka after the effects of the outcome, not before', () => {
    // A critical failure adds 9: from 35 to 44. A message for 30 to 36 fits before, not after.
    const random = scriptedRandom(1, 0, 0, 0, 26);

    const turn = takeChoice(
      input(rolled(), {
        random,
        chatMessages: [
          chat('before', 'critical', 30, 36),
          chat('after', 'critical', 40, 50),
        ],
      }),
    );

    random.assertDone();
    expect(turn.step).toMatchObject({
      check: { tier: 'criticalFailure' },
      after: { odklejka: 44 },
    });
    expect(turn.step.chat.map((line) => line.text)).toEqual(['tekst after']);
  });

  it('shows a choice without a roll the messages of any moment, and a career that ends too', () => {
    const random = scriptedRandom(0, 0, 0, 26);

    const turn = takeChoice(
      input(skip, {
        random,
        chatMessages: [chat('moment', 'success'), chat('any')],
      }),
    );

    random.assertDone();
    expect(turn.step.ending).toBe('endedByOutcome');
    expect(turn.step.chat.map((line) => line.text)).toEqual(['tekst any']);
  });

  it('reports the fault of a drawn message and stores the outcome without chat', () => {
    const faults: string[] = [];

    const turn = takeChoice(
      input(rolled(), {
        random: scriptedRandom(11, 0),
        chatMessages: [chat('bad', 'any', 0, 100, '{{nazwa}} gra')],
        onChatFault: (fault) => faults.push(fault),
      }),
    );

    expect(turn.step).toMatchObject({ check: { tier: 'success' }, chat: [] });
    expect(faults).toEqual([
      'chat message bad: it may hold only the nickname of the player',
    ]);
  });

  it('never gives a viewer the name of a status the outcome granted', () => {
    const status: Status = {
      ...PARTNER_NETWORK,
      description: '{{nazwa2}} Cię wspiera.',
    };
    // The d20; the name of the status (Zgryźliwy_Bóbr, no number); then the message, and a
    // viewer whose first candidate is that same name, so it is drawn again: Szalony_Kabanos.
    const random = scriptedRandom(11, 2, 2, 100, 0, 2, 2, 26, 0, 0, 26);

    const turn = takeChoice(
      input(rolled(), {
        random,
        statuses: new Map([[status.id, status]]),
        chatMessages: [chat('a')],
      }),
    );

    random.assertDone();
    expect(turn.step.chat).toEqual([
      { author: 'Szalony_Kabanos', text: 'tekst a' },
    ]);
  });

  it('never gives a viewer the name of a status the outcome granted', () => {
    const named: Status = { ...PARTNER_NETWORK, name: 'Szalony_Kabanos' };
    // The d20; the message and a viewer whose first candidate is the name of the status, so it
    // is drawn again: Wąsaty_Dzik.
    const random = scriptedRandom(11, 0, 0, 0, 26, 1, 1, 26);

    const turn = takeChoice(
      input(rolled(), {
        random,
        statuses: new Map([[named.id, named]]),
        chatMessages: [chat('a')],
      }),
    );

    random.assertDone();
    expect(turn.step.chat).toEqual([
      { author: 'Wąsaty_Dzik', text: 'tekst a' },
    ]);
  });
});
