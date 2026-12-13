import { describe, expect, it } from 'vitest';
import { scriptedRandom } from '../../test/scripted-random.js';
import { LIMITS, PHRASES } from '../../test/text-fixtures.js';
import { ContentError, type Random } from '../rules/index.js';
import type { Status } from '@pss/shared';
import { PARTNER_NETWORK } from '../../test/rules-fixtures.js';
import { drawNamedCast, grantedStatuses } from './named-cast.js';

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

describe('grantedStatuses', () => {
  const fanClub: Status = {
    id: 'fan-club',
    name: 'Fan klub',
    description: '{{nazwa}} i {{nazwa2}} dołączają.',
    effects: [],
  };
  const statuses = new Map([
    [PARTNER_NETWORK.id, PARTNER_NETWORK],
    [fanClub.id, fanClub],
  ]);

  it('lists the statuses the career gained, in the order it gained them', () => {
    // The names of the fan club that the start lacks: the beginning, the ending, no number.
    const random = scriptedRandom(2, 2, 100);

    const granted = grantedStatuses(
      { statusIds: [] },
      { statusIds: ['fan-club', 'partner-network'] },
      statuses,
      source(random),
      { nazwa: 'Wąsaty_Dzik77' },
    );

    random.assertDone();
    expect(granted).toEqual([
      {
        statusId: 'fan-club',
        cast: { nazwa: 'Wąsaty_Dzik77', nazwa2: 'Zgryźliwy_Bóbr' },
      },
      { statusId: 'partner-network', cast: { nazwa: 'Wąsaty_Dzik77' } },
    ]);
  });

  it('skips a status the career already held, and draws nothing for it', () => {
    const random = scriptedRandom();

    const granted = grantedStatuses(
      { statusIds: ['fan-club'] },
      { statusIds: ['fan-club'] },
      statuses,
      source(random),
      {},
    );

    expect(granted).toEqual([]);
    expect(random.calls).toEqual([]);
  });
});
