import { describe, expect, it } from 'vitest';
import { scriptedRandom } from '../../../test/scripted-random.js';
import { LIMITS, MASKED, PHRASES } from '../../../test/text-fixtures.js';
import { ContentError } from '../content-error.js';
import { generateNickname, NICKNAME_ATTEMPTS } from './nickname.js';

const only = (...texts: [string, 'beginning' | 'ending'][]) =>
  texts.map(([text, kind], index) => ({ id: `p${index}`, kind, text }));

function generate(
  script: number[],
  options: {
    exclude?: readonly string[];
    limits?: Partial<typeof LIMITS>;
    avoid?: typeof MASKED;
    phrases?: typeof PHRASES;
  } = {},
) {
  const random = scriptedRandom(...script);
  const result = generateNickname(
    options.phrases ?? PHRASES,
    options.exclude ?? [],
    { ...LIMITS, ...options.limits },
    random,
    options.avoid,
  );
  random.assertDone();
  return result;
}

describe('generateNickname (rul-7 table)', () => {
  it.each([
    [1, [0, 0, 26], {}, 'Szalony_Kabanos'],
    [2, [1, 1, 25, 77], {}, 'Wąsaty_Dzik77'],
    [3, [2, 2, 100], {}, 'Zgryźliwy_Bóbr'],
    [4, [0, 0, 26, 1, 1, 26], { exclude: ['szalony_kabanos'] }, 'Wąsaty_Dzik'],
    [
      5,
      [2, 0, 26, 0, 1, 26],
      { limits: { nicknameMaxLength: 14 } },
      'Szalony_Dzik',
    ],
    [6, [2, 2, 26], { limits: { nicknameMaxLength: 14 } }, 'Zgryźliwy_Bóbr'],
    [
      7,
      [1, 0, 1, 99, 1, 0, 26],
      { limits: { nicknameMaxLength: 15 } },
      'Wąsaty_Kabanos',
    ],
  ] as const)('#%i', (_n, script, options, expected) => {
    expect(generate([...script], options)).toBe(expected);
  });

  it('#8: with avoidWords a candidate that would be masked is drawn again', () => {
    const stem = [MASKED[1]!]; // dzik, a stem

    expect(generate([1, 1, 26, 1, 0, 26], { avoid: stem })).toBe(
      'Wąsaty_Kabanos',
    );
  });

  it('draws the beginning, the ending, the chance and, on a hit, the number', () => {
    const random = scriptedRandom(1, 2, 10, 5);

    const nickname = generateNickname(PHRASES, [], LIMITS, random);

    expect(nickname).toBe('Wąsaty_Bóbr5');
    expect(random.calls).toEqual([
      [0, 2],
      [0, 2],
      [1, 100],
      [1, 99],
    ]);
  });

  it('the length counts code points', () => {
    const smiley = only(['A😀', 'beginning'], ['B', 'ending']);

    expect(
      generate([0, 0, 26], {
        phrases: smiley,
        limits: { nicknameMinLength: 4, nicknameMaxLength: 4 },
      }),
    ).toBe('A😀_B');
  });

  it('a nickname exactly at the shortest limit is allowed', () => {
    expect(
      generate([0, 0, 26], {
        phrases: only(['A', 'beginning'], ['B', 'ending']),
        limits: { nicknameMinLength: 3 },
      }),
    ).toBe('A_B');
  });

  it('#9: gives up after 20 candidates when every one is the player', () => {
    const script = Array.from({ length: NICKNAME_ATTEMPTS }, () => [
      0, 0, 26,
    ]).flat();
    const random = scriptedRandom(...script);

    expect(() =>
      generateNickname(
        only(['A', 'beginning'], ['B', 'ending']),
        ['a_b'],
        LIMITS,
        random,
      ),
    ).toThrow(/phrase list is too small/);
    random.assertDone();
  });

  it('#10: gives up when every candidate is too short', () => {
    const script = Array.from({ length: NICKNAME_ATTEMPTS }, () => [
      0, 0, 26,
    ]).flat();

    expect(() =>
      generate(script, {
        phrases: only(['A', 'beginning'], ['B', 'ending']),
        limits: { nicknameMinLength: 4 },
      }),
    ).toThrow(ContentError);
  });

  it.each([
    ['no beginnings', only(['A', 'ending'])],
    ['no endings', only(['A', 'beginning'])],
    ['no phrases', []],
  ])('#11: %s throws without a draw', (_name, phrases) => {
    expect(() => generate([], { phrases })).toThrow(
      /needs a beginning and an ending/,
    );
  });
});
