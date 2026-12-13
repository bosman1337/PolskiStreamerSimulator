import { createHash } from 'node:crypto';
import type { Random } from '../rules/index.js';

/**
 * A source of chance that repeats itself: the same seed gives the same draws, every time. It is
 * for names a view must show the same on every request without having stored them (a held status
 * whose description gained a placeholder after the career got it). It is not for a roll: nothing
 * secret hangs on it, and it is predictable by design. The generator is mulberry32, seeded from
 * a hash of the text.
 */
export function seededRandom(seed: string): Random {
  let state = createHash('sha256').update(seed).digest().readUInt32LE(0);
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
  };
}
