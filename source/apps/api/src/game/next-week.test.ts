import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { BYK } from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import { careerAt, DUEL } from '../../test/situation-fixtures.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { startNextWeek } from './next-week.js';
import type { WeekInput } from './week-steps.js';

// The start of the next week (docs/02-core-loop.md, "Week sequence", step 7): the week number goes
// up and the week opens like every other.

function input(overrides: Partial<WeekInput> = {}): WeekInput {
  return {
    state: careerAt(1),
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

describe('startNextWeek', () => {
  it('moves to the next week and opens its situation', () => {
    const random = scriptedRandom(0);

    const opened = startNextWeek(input({ state: careerAt(1), random }));

    random.assertDone();
    expect(opened.state.week).toBe(2);
    expect(opened.step).toMatchObject({
      kind: 'situation',
      extra: false,
      situation: { id: 'duel' },
    });
  });

  it('makes the sponsor check of the week that starts, not of the one that ended', () => {
    // Week 3 closed; week 4 is a sponsor week: the chance (75 <= 75) and the only sponsor.
    const random = scriptedRandom(75, 0);

    const opened = startNextWeek(input({ state: careerAt(3), random }));

    random.assertDone();
    expect(opened.state.week).toBe(4);
    expect(opened.step).toMatchObject({
      kind: 'sponsorOffer',
      sponsor: { id: 'byk' },
    });
  });

  it('lets a week with no situation pass with its settlement alone', () => {
    const opened = startNextWeek(
      input({
        state: careerAt(1),
        content: {
          situations: [],
          sponsors: [],
          phrases: PHRASES,
          chatMessages: [],
        },
      }),
    );

    expect(opened.state.week).toBe(2);
    expect(opened.step).toMatchObject({
      kind: 'betweenStreams',
      settlement: { week: 2 },
    });
  });

  it('refuses an ended career', () => {
    expect(() =>
      startNextWeek(
        input({ state: { ...careerAt(5), endReason: 'bankruptcy' } }),
      ),
    ).toThrow(RangeError);
  });

  it('refuses to go past the last week', () => {
    expect(() => startNextWeek(input({ state: careerAt(52) }))).toThrow(
      RangeError,
    );
  });
});
