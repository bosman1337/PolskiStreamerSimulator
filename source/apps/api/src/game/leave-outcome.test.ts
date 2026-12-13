import type { CareerStats } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { BYK } from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import { careerAt, DUEL, FIRST_STREAM } from '../../test/situation-fixtures.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { leaveOutcome } from './leave-outcome.js';
import type { StoredOutcome } from './step-record.js';
import type { WeekInput } from './week-steps.js';

// Leaving an outcome (docs/02-core-loop.md, "Week sequence", steps 4 to 6).

const STATS: CareerStats = careerAt(1).stats;

function outcome(overrides: Partial<StoredOutcome> = {}): StoredOutcome {
  return {
    kind: 'outcome',
    extra: false,
    cast: { nazwa: 'Wąsaty_Dzik77' },
    choice: { id: 'go', label: 'go' },
    check: null,
    text: 'Poszło {{nazwa}}.',
    cost: 0,
    effects: [],
    before: STATS,
    after: STATS,
    ending: null,
    chat: [],
    ...overrides,
  };
}

function input(overrides: Partial<WeekInput> = {}): WeekInput {
  return {
    state: careerAt(1),
    settings: DEFAULT_SETTINGS,
    content: {
      situations: [DUEL, FIRST_STREAM],
      sponsors: [BYK],
      phrases: PHRASES,
      chatMessages: [],
    },
    limits: LIMITS,
    nickname: 'Wąsaty_Dzik77',
    history: [{ situationId: 'duel', week: 1 }],
    random: scriptedRandom(),
    onChatFault: () => undefined,
    ...overrides,
  };
}

describe('leaveOutcome', () => {
  it('gives the extra situation when the chance comes up after the first one', () => {
    // 25 <= 25: the extra situation, then the only one left (the duel was drawn this week).
    const random = scriptedRandom(25, 0);

    const left = leaveOutcome(input({ random }), outcome());

    random.assertDone();
    expect(left.state).toEqual(careerAt(1));
    expect(left.step).toMatchObject({
      kind: 'situation',
      extra: true,
      situation: { id: 'first-stream' },
    });
  });

  it('settles the week when the chance does not come up', () => {
    const random = scriptedRandom(26);

    const left = leaveOutcome(input({ random }), outcome());

    random.assertDone();
    expect(left.step).toMatchObject({
      kind: 'betweenStreams',
      settlement: { week: 1, subscriptions: { before: 100, growth: 2 } },
    });
    expect(left.state.stats.subscriptions).toBe(102);
    expect(left.state.week).toBe(1);
  });

  it('makes the draw even when no other situation could come up', () => {
    // The chance succeeds but nothing else is eligible: no extra situation, the settlement.
    const random = scriptedRandom(1);

    const left = leaveOutcome(
      input({
        random,
        content: {
          situations: [DUEL],
          sponsors: [],
          phrases: PHRASES,
          chatMessages: [],
        },
      }),
      outcome(),
    );

    random.assertDone();
    expect(left.step.kind).toBe('betweenStreams');
  });

  it('settles the week after the extra situation, with no draw', () => {
    const random = scriptedRandom();

    const left = leaveOutcome(input({ random }), outcome({ extra: true }));

    expect(random.calls).toEqual([]);
    expect(left.step.kind).toBe('betweenStreams');
  });

  it('ends the career in the settlement of the last week', () => {
    const state = careerAt(52);

    const left = leaveOutcome(
      input({ state, random: scriptedRandom() }),
      outcome({ extra: true }),
    );

    expect(left.state.endReason).toBe('completed');
    expect(left.step).toMatchObject({
      kind: 'summary',
      endingText: null,
      lastSettlement: { week: 52 },
    });
  });

  it('goes straight to the summary when the outcome ended the career, with no draw and no settlement', () => {
    const random = scriptedRandom();
    const state = { ...careerAt(7), endReason: 'endedByOutcome' as const };

    const left = leaveOutcome(
      input({ state, random }),
      outcome({ ending: 'endedByOutcome' }),
    );

    expect(random.calls).toEqual([]);
    expect(left.state).toEqual(state);
    expect(left.step).toEqual({
      kind: 'summary',
      endingText: 'Poszło {{nazwa}}.',
      cast: { nazwa: 'Wąsaty_Dzik77' },
      lastSettlement: null,
    });
  });

  it('refuses an outcome that does not say how the career ended', () => {
    const state = { ...careerAt(7), endReason: 'bankruptcy' as const };
    expect(() => leaveOutcome(input({ state }), outcome())).toThrow(RangeError);
  });
});
