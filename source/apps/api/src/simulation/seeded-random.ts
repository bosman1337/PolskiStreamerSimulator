import type { Random } from '../rules/index.js';

/**
 * A seeded Random for the balance simulation (mulberry32): the same seed plays the same
 * careers, so a run can be repeated and compared after a change of the settings. Careers of
 * real players draw from a secure source instead (CAR-3); a simulation needs repeatability, not
 * secrecy.
 */
export function seededRandom(seed: number): Random {
  if (!Number.isInteger(seed)) {
    throw new RangeError(`a seed is a whole number, not ${seed}`);
  }
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    int(min, max) {
      if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) {
        throw new RangeError(`no whole number from ${min} to ${max}`);
      }
      return min + Math.floor(next() * (max - min + 1));
    },
  };
}
