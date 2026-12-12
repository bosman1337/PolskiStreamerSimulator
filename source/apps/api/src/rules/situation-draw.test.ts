import type { Situation } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../../test/default-settings.js';
import { scriptedRandom } from '../../test/scripted-random.js';
import {
  careerAt,
  DUEL,
  FIRST_STREAM,
  GALA,
  log,
  PARTNER_INVITE,
  SITUATIONS,
  situation,
  TWO_STATUSES,
} from '../../test/situation-fixtures.js';
import {
  drawSituation,
  offeredStatusIds,
  rollExtraSituation,
} from './situation-draw.js';

/** The history H of the specification: the player refused partner-invite in week 2. */
const H = log(
  ['partner-invite', 2],
  ['first-stream', 2],
  ['duel', 3],
  ['gala', 6],
);

function draw(
  situations: Situation[],
  week: number,
  odklejka: number,
  statusIds: string[],
  history: ReturnType<typeof log>,
  script: number[],
) {
  const random = scriptedRandom(...script);
  const result = drawSituation(
    situations,
    careerAt(week, odklejka, statusIds),
    history,
    DEFAULT_SETTINGS,
    random,
  );
  random.assertDone();
  return result?.id ?? null;
}

describe('drawSituation (rul-4 table)', () => {
  it.each([
    [1, 2, 50, [], [], [0], 'partner-invite'],
    [2, 2, 50, [], log(['partner-invite', 2]), [1], 'first-stream'],
    [
      3,
      6,
      65,
      [],
      log(['partner-invite', 2], ['first-stream', 2], ['duel', 3]),
      [0],
      'gala',
    ],
    [4, 10, 50, [], H, [0], 'partner-invite'],
    [5, 9, 65, [], H, [], 'duel'],
    [
      6,
      12,
      50,
      ['partner-network'],
      [...H, ...log(['partner-invite', 10])],
      [0],
      'partner-meetup',
    ],
    [
      7,
      13,
      50,
      ['partner-network'],
      [...H, ...log(['partner-invite', 10], ['partner-meetup', 12])],
      [],
      'duel',
    ],
  ] as const)(
    '#%i: week %i, odklejka %i, %j',
    (_n, week, odklejka, statuses, history, script, expected) => {
      expect(
        draw(
          SITUATIONS,
          week,
          odklejka,
          [...statuses],
          [...history],
          [...script],
        ),
      ).toBe(expected);
    },
  );

  it('#2 with [0] gives duel: the order of the list', () => {
    expect(draw(SITUATIONS, 2, 50, [], log(['partner-invite', 2]), [0])).toBe(
      'duel',
    );
  });
});

describe('the fallback (rule 5)', () => {
  const breakingNews = situation('breaking-news', { priority: true });

  it('priority first, though another was used longer ago', () => {
    expect(
      draw(
        [breakingNews, DUEL],
        5,
        50,
        [],
        log(['duel', 1], ['breaking-news', 2]),
        [],
      ),
    ).toBe('breaking-news');
  });

  it('a status offer is never the fallback, though it was used longer ago', () => {
    expect(
      draw(
        [DUEL, PARTNER_INVITE],
        5,
        50,
        [],
        log(['partner-invite', 1], ['duel', 2]),
        [],
      ),
    ).toBe('duel');
  });

  it('the one used longest ago, by the position in the log', () => {
    const sameWeek = log(['gala', 3], ['duel', 3]);

    expect(draw([DUEL, GALA], 5, 70, [], sameWeek, [])).toBe('gala');
  });
});

describe('more edges (rul-4 #10-#18)', () => {
  it('#10: nothing eligible gives null, with no draw', () => {
    expect(draw([GALA], 5, 50, [], [], [])).toBeNull();
  });

  it('#11: no situations', () => {
    expect(draw([], 5, 50, [], [], [])).toBeNull();
  });

  it('#12: not twice in the same week', () => {
    expect(draw([DUEL], 3, 50, [], log(['duel', 3]), [])).toBeNull();
  });

  it.each([
    [[0], 'duel'],
    [[1], 'first-stream'],
  ])('#13: the order of the list, script %j', (script, expected) => {
    expect(draw([DUEL, FIRST_STREAM], 2, 50, [], [], script)).toBe(expected);
  });

  it('#14: both ends of the ranges are included', () => {
    const edge = situation('edge', {
      odklejka: { from: 50, to: 50 },
      weeks: { from: 7, to: 7 },
    });

    expect(draw([edge], 7, 50, [], [], [0])).toBe('edge');
  });

  it('#15: odklejka outside the range', () => {
    expect(
      draw(
        [situation('edge', { odklejka: { from: 51, to: 100 } })],
        7,
        50,
        [],
        [],
        [],
      ),
    ).toBeNull();
  });

  it('#16: a situation that offers two statuses is eligible while one is missing', () => {
    expect(
      draw([DUEL, TWO_STATUSES], 5, 50, ['partner-network'], [], [0]),
    ).toBe('two-statuses');
  });

  it('#17: and not once the player holds both', () => {
    expect(
      draw(
        [DUEL, TWO_STATUSES],
        5,
        50,
        ['partner-network', 'fan-club'],
        [],
        [0],
      ),
    ).toBe('duel');
  });

  it('#18: the entry of a removed situation is ignored', () => {
    expect(draw([DUEL], 5, 50, [], log(['removed-one', 1]), [0])).toBe('duel');
  });

  it('a disabled situation is never drawn, not even as the fallback', () => {
    const disabled = situation('off', { enabled: false });

    expect(draw([disabled], 5, 50, [], log(['off', 1]), [])).toBeNull();
    expect(draw([disabled], 5, 50, [], [], [])).toBeNull();
  });

  it('a single candidate still takes one draw', () => {
    const random = scriptedRandom(0);

    drawSituation([DUEL], careerAt(2), [], DEFAULT_SETTINGS, random);

    expect(random.calls).toEqual([[0, 0]]);
  });

  it('the retry weeks are a setting: 8 weeks is eligible, 7 is not', () => {
    const history = log(['partner-invite', 2]);
    const at = (week: number, retry: number) =>
      drawSituation(
        [PARTNER_INVITE],
        careerAt(week),
        history,
        { ...DEFAULT_SETTINGS, statusOfferRetryWeeks: retry },
        scriptedRandom(...(week - 2 >= retry ? [0] : [])),
      );

    expect(at(10, 8)?.id).toBe('partner-invite');
    expect(at(9, 8)).toBeNull();
    expect(at(6, 4)?.id).toBe('partner-invite');
  });

  it('does not change what it was given', () => {
    const state = careerAt(2);
    const copy = structuredClone([SITUATIONS, state]);

    drawSituation(SITUATIONS, state, [], DEFAULT_SETTINGS, scriptedRandom(0));

    expect([SITUATIONS, state]).toEqual(copy);
  });

  it.each([
    ['an ended career', { ...careerAt(5), endReason: 'bankruptcy' as const }],
    ['week 53', careerAt(53)],
    ['week 0', careerAt(0)],
  ])('refuses %s', (_name, state) => {
    expect(() =>
      drawSituation(SITUATIONS, state, [], DEFAULT_SETTINGS, scriptedRandom()),
    ).toThrow(RangeError);
  });
});

describe('offeredStatusIds', () => {
  it.each([
    [PARTNER_INVITE, ['partner-network']],
    [DUEL, []],
    [TWO_STATUSES, ['partner-network', 'fan-club']],
  ])('%#', (given, expected) => {
    expect(offeredStatusIds(given)).toEqual(expected);
  });

  it('lists a status granted on several tiers once, and reads a choice without a roll', () => {
    const odd = situation('odd', {
      choices: [
        {
          cost: 0,
          requirements: { odklejka: null, statusId: null },
          id: 'plain',
          label: 'plain',
          kind: 'noRoll',
          outcome: {
            text: 'x',
            effects: [
              { kind: 'grantStatus', statusId: 'fan-club' },
              { kind: 'grantStatus', statusId: 'fan-club' },
            ],
          },
        },
      ],
    });

    expect(offeredStatusIds(odd)).toEqual(['fan-club']);
  });
});

describe('rollExtraSituation', () => {
  it.each([
    [25, 25, true],
    [25, 26, false],
    [25, 1, true],
    [25, 100, false],
    [0, 1, false],
    [100, 100, true],
  ])('chance %i%%, script [%i] gives %s', (percent, roll, expected) => {
    const random = scriptedRandom(roll);

    expect(
      rollExtraSituation(
        { ...DEFAULT_SETTINGS, extraSituationChancePercent: percent },
        random,
      ),
    ).toBe(expected);
    random.assertDone();
  });
});
