import { randomInt } from 'node:crypto';
import type { Random } from '../rules/index.js';

/** Injection token of the `Random` the game draws with; tests give it scripted draws. */
export const RANDOM = Symbol('RANDOM');

/**
 * The server's source of chance: Node's cryptographically secure generator. `randomInt` leaves
 * the upper bound out, the rules include it, hence the `+ 1`. It has no bias, and a player
 * cannot predict a roll from earlier ones (docs/08-tech.md).
 */
export class SecureRandom implements Random {
  int(min: number, max: number): number {
    return randomInt(min, max + 1);
  }
}
