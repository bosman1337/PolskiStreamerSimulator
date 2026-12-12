import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { BYK, withStats } from '../../test/rules-fixtures.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import {
  careerAt,
  DUEL,
  GALA,
  situation,
} from '../../test/situation-fixtures.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { ContentError, settleWeek } from '../rules/index.js';
import {
  openSituation,
  openWeek,
  settle,
  situationTexts,
  type WeekInput,
} from './week-steps.js';

// How a week opens (docs/02-core-loop.md, "Week sequence"). The draws are scripted: each case
// lists them in the order the specifications give.

function input(overrides: Partial<WeekInput> = {}): WeekInput {
  return {
    state: careerAt(1),
    settings: DEFAULT_SETTINGS,
    content: { situations: [DUEL], sponsors: [BYK], phrases: PHRASES },
    limits: LIMITS,
    nickname: 'Wąsaty_Dzik77',
    history: [],
    random: scriptedRandom(),
    ...overrides,
  };
}

describe('openWeek', () => {
  it('opens a week that is not a sponsor week with its situation, and no sponsor draw', () => {
    const random = scriptedRandom(0);

    const opened = openWeek(input({ random }));

    random.assertDone();
    expect(random.calls).toEqual([[0, 0]]);
    expect(opened.state).toEqual(careerAt(1));
    expect(opened.step).toEqual({
      kind: 'situation',
      extra: false,
      situation: { id: 'duel', text: 'duel', choices: DUEL.choices },
      cast: {},
    });
  });

  it('keeps only what the player sees and the outcome needs of the situation', () => {
    const opened = openWeek(input({ random: scriptedRandom(0) }));

    expect(opened.step).toHaveProperty('situation');
    const { situation: snapshot } = opened.step as { situation: object };
    expect(Object.keys(snapshot).sort()).toEqual(['choices', 'id', 'text']);
  });

  it('offers the sponsor in a sponsor week, with its terms and a cast for its description', () => {
    const state = careerAt(4);
    const content = {
      situations: [DUEL],
      sponsors: [{ ...BYK, description: 'Napój dla {{nazwa}}.' }],
      phrases: PHRASES,
    };
    // The chance (75 <= 75), the only sponsor, then the name: Wąsaty, Dzik, no number.
    const random = scriptedRandom(75, 0, 1, 1, 100);

    const opened = openWeek(input({ state, content, random }));

    random.assertDone();
    expect(opened.state).toEqual(state);
    expect(opened.step).toEqual({
      kind: 'sponsorOffer',
      sponsor: {
        id: 'byk',
        name: 'Energetyk Byk',
        description: 'Napój dla {{nazwa}}.',
        effects: BYK.effects,
      },
      cast: { nazwa: 'Wąsaty_Dzik' },
    });
  });

  it('goes on to the situation when the sponsor chance fails', () => {
    const random = scriptedRandom(76, 0);

    const opened = openWeek(input({ state: careerAt(4), random }));

    random.assertDone();
    expect(opened.step.kind).toBe('situation');
  });

  it('makes no sponsor offer while a sponsor is active', () => {
    const state = {
      ...careerAt(4),
      activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 2 },
    };
    const random = scriptedRandom(0);

    const opened = openWeek(input({ state, random }));

    random.assertDone();
    expect(opened.step.kind).toBe('situation');
  });
});

describe('openSituation', () => {
  it('marks the additional situation of the week', () => {
    const opened = openSituation(input({ random: scriptedRandom(0) }), true);

    expect(opened.step).toMatchObject({ kind: 'situation', extra: true });
  });

  it('draws the names of the placeholders once, after the situation, never the nickname', () => {
    const talking = situation('talking', {
      text: '{{nazwa}} dzwoni do {{gracz}}.',
    });
    const content = { situations: [talking], sponsors: [], phrases: PHRASES };
    // The situation, then {{nazwa}}: Szalony, Kabanos, a number (25 <= 25) of 7.
    const random = scriptedRandom(0, 0, 0, 25, 7);

    const opened = openSituation(input({ content, random }), false);

    random.assertDone();
    expect(opened.step).toMatchObject({ cast: { nazwa: 'Szalony_Kabanos7' } });
  });

  it('keeps the used situations in mind: with none left it takes the one used longest ago', () => {
    const state = careerAt(3);
    // No draw: the fallback makes none (docs/rules/rul-4-situation-draw.md).
    const opened = openSituation(
      input({ state, history: [{ situationId: 'duel', week: 2 }] }),
      false,
    );

    expect(opened.step).toMatchObject({
      kind: 'situation',
      situation: { id: 'duel' },
    });
  });

  it('settles the week when nothing is eligible', () => {
    const state = careerAt(1, 0);
    const content = { situations: [GALA], sponsors: [], phrases: PHRASES };

    const opened = openSituation(input({ state, content }), false);

    const expected = settleWeek(state, DEFAULT_SETTINGS);
    expect(opened.state).toEqual(expected.state);
    expect(opened.step).toEqual({
      kind: 'betweenStreams',
      settlement: expected.settlement,
    });
  });

  it('does not change the week number when it settles', () => {
    const opened = openSituation(
      input({ content: { situations: [], sponsors: [], phrases: PHRASES } }),
      false,
    );
    expect(opened.state.week).toBe(1);
  });
});

describe('settle', () => {
  it('is the step between streams while the career goes on', () => {
    const opened = settle(input());

    expect(opened.state.endReason).toBeNull();
    expect(opened.step.kind).toBe('betweenStreams');
  });

  it('is the summary of a completed career after the settlement of the last week', () => {
    const state = careerAt(DEFAULT_SETTINGS.careerLengthWeeks);

    const opened = settle(input({ state }));

    const { settlement } = settleWeek(state, DEFAULT_SETTINGS);
    expect(opened.state.endReason).toBe('completed');
    expect(opened.step).toEqual({
      kind: 'summary',
      endingText: null,
      cast: {},
      lastSettlement: settlement,
    });
  });

  it('is the summary of a bankruptcy, which counts the week it happened in', () => {
    const state = withStats(careerAt(12), { money: -5000 });

    const opened = settle(input({ state }));

    expect(opened.state.endReason).toBe('bankruptcy');
    expect(opened.step).toMatchObject({ kind: 'summary', endingText: null });
  });
});

describe('situationTexts', () => {
  it('lists the text, every label and every outcome text', () => {
    const texts = situationTexts(
      situation('s', {
        text: 'T',
        choices: [
          {
            id: 'a',
            label: 'A',
            cost: 0,
            requirements: { odklejka: null, statusId: null },
            kind: 'noRoll',
            outcome: { text: 'skip text', effects: [] },
          },
          {
            id: 'b',
            label: 'B',
            cost: 0,
            requirements: { odklejka: null, statusId: null },
            kind: 'rolled',
            situationType: 'talking',
            threshold: 10,
            outcomes: {
              criticalFailure: { text: 'cf', effects: [] },
              failure: { text: 'f', effects: [] },
              success: { text: 's', effects: [] },
              criticalSuccess: { text: 'cs', effects: [] },
            },
          },
        ],
      }),
    );

    expect(texts).toEqual(['T', 'A', 'skip text', 'B', 'cf', 'f', 's', 'cs']);
  });
});

describe('a fault of the content', () => {
  it('names the situation whose text cannot be filled, and keeps the cause', () => {
    const broken = situation('broken', { text: '{{nazwa4}} dzwoni' });
    const content = { situations: [broken], sponsors: [], phrases: PHRASES };

    const attempt = () =>
      openWeek(input({ content, random: scriptedRandom(0) }));

    expect(attempt).toThrow(ContentError);
    expect(attempt).toThrow('situation broken: unknown placeholder {{nazwa4}}');
    try {
      attempt();
    } catch (error) {
      expect((error as ContentError).cause).toBeInstanceOf(ContentError);
    }
  });

  it('names the sponsor whose description cannot be filled', () => {
    const content = {
      situations: [DUEL],
      sponsors: [{ ...BYK, description: '{{nazwa4}}' }],
      phrases: PHRASES,
    };
    expect(() =>
      openWeek(
        input({
          state: careerAt(4),
          content,
          random: scriptedRandom(75, 0),
        }),
      ),
    ).toThrow('sponsor byk: unknown placeholder {{nazwa4}}');
  });

  it('names the situation when there are too few phrases for its names', () => {
    const talking = situation('talking', { text: '{{nazwa}}' });
    const content = { situations: [talking], sponsors: [], phrases: [] };
    expect(() =>
      openWeek(input({ content, random: scriptedRandom(0) })),
    ).toThrow(
      'situation talking: the phrase list needs a beginning and an ending',
    );
  });

  it('does not make a ContentError of another error', () => {
    const talking = situation('talking', { text: '{{nazwa}}' });
    const content = { situations: [talking], sponsors: [], phrases: PHRASES };
    // The script gives 7 where the situation draw accepts only 0: a RangeError of the test
    // random stands for any bug.
    const attempt = () =>
      openWeek(input({ content, random: scriptedRandom(7) }));
    expect(attempt).toThrow(RangeError);
    expect(attempt).not.toThrow(ContentError);
  });
});
