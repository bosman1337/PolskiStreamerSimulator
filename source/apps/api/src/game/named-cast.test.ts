import { describe, expect, it } from 'vitest';
import { scriptedRandom } from '../../test/scripted-random.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { ContentError, type Random } from '../rules/index.js';
import { drawNamedCast } from './named-cast.js';

const source = (random: Random = scriptedRandom()) => ({
  phrases: PHRASES,
  nickname: 'Gracz',
  limits: LIMITS,
  random,
});

describe('drawNamedCast', () => {
  it('draws the names the texts use', () => {
    const random = scriptedRandom(1, 1, 25, 77);
    expect(
      drawNamedCast('situation s', ['{{nazwa}} dzwoni.'], source(random)),
    ).toEqual({
      nazwa: 'Wąsaty_Dzik77',
    });
    random.assertDone();
  });

  it('keeps the start cast and draws only what it lacks', () => {
    const random = scriptedRandom(2, 2, 100);
    expect(
      drawNamedCast('status s', ['{{nazwa}} i {{nazwa2}}.'], source(random), {
        nazwa: 'Wąsaty_Dzik77',
      }),
    ).toEqual({ nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' });
    random.assertDone();
  });

  it('names what failed, without the nickname of the player', () => {
    let thrown: unknown;
    try {
      drawNamedCast('status s1', ['{{nazwa}}'], { ...source(), phrases: [] });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ContentError);
    expect((thrown as ContentError).message).toMatch(/^status s1: /);
    expect((thrown as ContentError).message).not.toContain('Gracz');
  });

  it('does not touch an error that is not a fault of the content', () => {
    const broken: Random = {
      int: () => {
        throw new TypeError('bug');
      },
    };
    expect(() =>
      drawNamedCast('situation s', ['{{nazwa}}'], source(broken)),
    ).toThrow(TypeError);
  });
});
