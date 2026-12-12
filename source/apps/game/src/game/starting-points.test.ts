import { describe, expect, it } from 'vitest';
import { gameConfig } from '../test/config';
import {
  defaultStartingPointId,
  describeStartingPoint,
} from './starting-points';

const [hard, normal, easy] = gameConfig.startingPoints;
const all = gameConfig.startingPoints;

describe('describeStartingPoint', () => {
  it('names the hardest point and gives its numbers', () => {
    expect(describeStartingPoint(hard!, all)).toBe(
      '0 zł, sprzęt na poziomie 1, 10 subów. Najtrudniej, wynik × 2.',
    );
  });

  it('writes the multiplier with a decimal comma and groups the thousands', () => {
    expect(describeStartingPoint(normal!, all)).toBe(
      '1\u00a0500 zł, sprzęt na poziomie 1, 25 subów. Wynik × 1,4.',
    );
  });

  it('names the easiest point', () => {
    expect(describeStartingPoint(easy!, all)).toBe(
      '6\u00a0000 zł, sprzęt na poziomie 2, 50 subów. Najłatwiej, wynik × 1.',
    );
  });

  it('names no point when all weigh the same', () => {
    expect(describeStartingPoint(hard!, [hard!])).toContain('Wynik × 2.');
  });

  it('gives a range when the items start on different levels', () => {
    const mixed = {
      ...normal!,
      equipment: { microphone: 1, camera: 3, computer: 2, monitor: 1 },
    };

    expect(describeStartingPoint(mixed, all)).toContain(
      'sprzęt od poziomu 1 do 3',
    );
  });
});

describe('defaultStartingPointId', () => {
  it('takes the middle point', () => {
    expect(defaultStartingPointId(all)).toBe('normal');
    expect(defaultStartingPointId([hard!, easy!])).toBe('hard');
  });

  it('is empty without points', () => {
    expect(defaultStartingPointId([])).toBe('');
  });
});
