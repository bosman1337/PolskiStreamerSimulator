import { describe, expect, it } from 'vitest';
import { scriptedRandom } from '../../../test/scripted-random.js';
import { LIMITS, MASKED, PHRASES } from '../../../test/text-fixtures.js';
import { ContentError } from '../content-error.js';
import {
  castNamesUsed,
  drawCast,
  fillText,
  type TextContext,
} from './placeholders.js';

/** The texts of the duel, T. */
const DUEL = [
  'Streamer {{nazwa}} wyzywa cię na pojedynek.',
  'Przyjmuję pojedynek',
  '{{nazwa}} przegrywa z {{gracz}}. {{nazwa2}} się śmieje.',
];
const PLAYER = 'Szalony_Kabanos';

describe('castNamesUsed', () => {
  it('lists the names the texts use, in the order of the names', () => {
    expect(castNamesUsed(DUEL)).toEqual(['nazwa', 'nazwa2']);
    expect(
      castNamesUsed(['{{nazwa3}} i {{nazwa}}', '{{gracz:a|b}} {{gracz}}']),
    ).toEqual(['nazwa', 'nazwa3']);
    expect(castNamesUsed(['Bez imion.'])).toEqual([]);
  });

  it('throws on an unknown placeholder', () => {
    expect(() => castNamesUsed(['{{nazwa4}}'])).toThrow(ContentError);
  });
});

describe('drawCast (rul-7 table)', () => {
  const draw = (texts: string[], script: number[]) => {
    const random = scriptedRandom(...script);
    const cast = drawCast(texts, PHRASES, PLAYER, LIMITS, random);
    random.assertDone();
    return cast;
  };

  it('#1: one name for each name the texts use', () => {
    expect(draw(DUEL, [1, 1, 25, 77, 2, 2, 100])).toEqual({
      nazwa: 'Wąsaty_Dzik77',
      nazwa2: 'Zgryźliwy_Bóbr',
    });
  });

  it('#2: a repeated name is drawn again', () => {
    expect(draw(DUEL, [1, 1, 25, 77, 1, 1, 25, 77, 0, 1, 26])).toEqual({
      nazwa: 'Wąsaty_Dzik77',
      nazwa2: 'Szalony_Dzik',
    });
  });

  it('#3: no names, no draws', () => {
    expect(draw(['Bez imion.'], [])).toEqual({});
  });

  it('#4: only nazwa3', () => {
    expect(draw(['{{nazwa3}} dzwoni.'], [2, 2, 26])).toEqual({
      nazwa3: 'Zgryźliwy_Bóbr',
    });
  });

  it('never gives a side character the player nickname, in any letter case', () => {
    expect(draw(['{{nazwa}}'], [0, 0, 26, 1, 1, 26])).toEqual({
      nazwa: 'Wąsaty_Dzik',
    });
  });

  describe('with a start cast, as for a held status', () => {
    const START = { nazwa: 'Wąsaty_Dzik77' };
    const drawFrom = (texts: string[], script: number[]) => {
      const random = scriptedRandom(...script);
      const cast = drawCast(texts, PHRASES, PLAYER, LIMITS, random, START);
      random.assertDone();
      return cast;
    };

    it('#5: only the name the start lacks is drawn', () => {
      expect(drawFrom(['{{nazwa}} i {{nazwa2}} płaczą.'], [2, 2, 100])).toEqual(
        { nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' },
      );
    });

    it('#6: the name of the start is not given again, and it stays though the text does not use it', () => {
      expect(
        drawFrom(['{{nazwa2}} dzwoni.'], [1, 1, 25, 77, 2, 2, 100]),
      ).toEqual({ nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' });
    });

    it('#7: a start that has every name the text uses is returned unchanged, with no draw', () => {
      expect(drawFrom(['{{nazwa}} płacze.'], [])).toEqual(START);
    });

    it('does not change the start it was given', () => {
      const start = { nazwa: 'Wąsaty_Dzik77' };
      drawCast(
        ['{{nazwa2}}'],
        PHRASES,
        PLAYER,
        LIMITS,
        scriptedRandom(2, 2, 100),
        start,
      );
      expect(start).toEqual({ nazwa: 'Wąsaty_Dzik77' });
    });
  });
});

describe('fillText with the mode off', () => {
  const tpl =
    'Streamer {{nazwa}} wyzywa cię na pojedynek. Jesteś {{gracz:gotowy|gotowa}}, {{gracz}}?';
  const context = (
    nickname: string,
    gender: 'male' | 'female',
    cast = {},
  ): TextContext => ({
    player: { nickname, gender },
    cast,
  });

  it.each([
    [
      tpl,
      'Szalony_Kabanos',
      'male',
      'Streamer Wąsaty_Dzik77 wyzywa cię na pojedynek. Jesteś gotowy, Szalony_Kabanos?',
    ],
    [
      tpl,
      'Zgryźliwa_Wydra',
      'female',
      'Streamer Wąsaty_Dzik77 wyzywa cię na pojedynek. Jesteś gotowa, Zgryźliwa_Wydra?',
    ],
    ['Był{{gracz:eś|aś}} tam.', 'Szalony_Kabanos', 'male', 'Byłeś tam.'],
    ['Był{{gracz:eś|aś}} tam.', 'Zgryźliwa_Wydra', 'female', 'Byłaś tam.'],
    ['Zrobił{{gracz:|a}} to.', 'Szalony_Kabanos', 'male', 'Zrobił to.'],
    [
      'Zwykły tekst {z klamrą}.',
      'Szalony_Kabanos',
      'male',
      'Zwykły tekst {z klamrą}.',
    ],
    [
      '{{gracz}} gramy dalej',
      'Szalony_Kabanos',
      'male',
      'Szalony_Kabanos gramy dalej',
    ],
  ] as const)('%s', (template, nickname, gender, expected) => {
    expect(
      fillText(
        template,
        context(nickname, gender, { nazwa: 'Wąsaty_Dzik77' }),
        null,
      ),
    ).toBe(expected);
  });

  it('keeps the same name across every text of the situation', () => {
    const cast = { nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' };

    const filled = DUEL.map((text) =>
      fillText(text, context(PLAYER, 'male', cast), null),
    );

    expect(filled[0]).toContain('Wąsaty_Dzik77');
    expect(filled[2]).toBe(
      'Wąsaty_Dzik77 przegrywa z Szalony_Kabanos. Zgryźliwy_Bóbr się śmieje.',
    );
  });

  it.each([
    '{{nazwa4}}',
    '{{nazwa}} dzwoni',
    '{{nazwa:a|b}}',
    '{{gracz:a}}',
    '{{ gracz }}',
    '{{gracz:a|b|c}}',
  ])('throws a ContentError on %s with an empty cast', (template) => {
    expect(() => fillText(template, context(PLAYER, 'male'), null)).toThrow(
      ContentError,
    );
  });
});

describe('fillText with the mode on', () => {
  const run = (template: string, nickname: string, cast = {}) =>
    fillText(template, { player: { nickname, gender: 'male' }, cast }, MASKED);

  it('masks the nicknames before they are put in, then the whole text', () => {
    expect(
      run(
        'Streamer {{nazwa}} wyzywa {{gracz}} na pojedynek o kabanos.',
        'Zgryźliwy_Bóbr',
        { nazwa: 'Wąsaty_Dzik77' },
      ),
    ).toBe(
      'Streamer W************ wyzywa Zgryźliwy_Bóbr na pojedynek o k******.',
    );
  });

  it('masks the player nickname', () => {
    expect(run('Cześć {{gracz}}!', 'Szalony_Kabanos')).toBe(
      'Cześć S**************!',
    );
  });

  it('with the mode off the same template is not masked', () => {
    expect(
      fillText(
        'Streamer {{nazwa}} wyzywa {{gracz}} na pojedynek o kabanos.',
        {
          player: { nickname: 'Zgryźliwy_Bóbr', gender: 'male' },
          cast: { nazwa: 'Wąsaty_Dzik77' },
        },
        null,
      ),
    ).toBe(
      'Streamer Wąsaty_Dzik77 wyzywa Zgryźliwy_Bóbr na pojedynek o kabanos.',
    );
  });

  it('an empty list masks nothing', () => {
    expect(
      fillText(
        'Kabanos {{gracz}}',
        { player: { nickname: 'Kabanos', gender: 'male' }, cast: {} },
        [],
      ),
    ).toBe('Kabanos Kabanos');
  });
});
