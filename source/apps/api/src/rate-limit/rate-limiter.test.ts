import { describe, expect, it } from 'vitest';
import { RateLimiter } from './rate-limiter.js';

const RULE = { max: 3, windowMs: 60_000 };

function limiterWithClock(maxKeys?: number) {
  const clock = { now: 1_000_000 };
  return { clock, limiter: new RateLimiter(maxKeys, () => clock.now) };
}

describe('RateLimiter', () => {
  it('allows calls up to the limit and refuses the next ones', () => {
    const { limiter } = limiterWithClock();

    const decisions = [1, 2, 3, 4, 5].map(() => limiter.hit('a', RULE));

    expect(decisions.map((d) => d.allowed)).toEqual([
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(decisions.map((d) => d.remaining)).toEqual([2, 1, 0, 0, 0]);
    expect(decisions[0]?.limit).toBe(3);
  });

  it('counts every key on its own', () => {
    const { limiter } = limiterWithClock();
    for (let i = 0; i < 3; i++) limiter.hit('a', RULE);

    expect(limiter.hit('a', RULE).allowed).toBe(false);
    expect(limiter.hit('b', RULE).allowed).toBe(true);
  });

  it('says how many seconds are left in the window', () => {
    const { limiter, clock } = limiterWithClock();

    expect(limiter.hit('a', RULE).resetSeconds).toBe(60);
    clock.now += 45_500;
    expect(limiter.hit('a', RULE).resetSeconds).toBe(15);
    clock.now += 14_499;
    expect(limiter.hit('a', RULE).resetSeconds).toBe(1);
  });

  it('starts a new window when the old one has ended', () => {
    const { limiter, clock } = limiterWithClock();
    for (let i = 0; i < 4; i++) limiter.hit('a', RULE);
    expect(limiter.hit('a', RULE).allowed).toBe(false);

    clock.now += 59_999;
    expect(limiter.hit('a', RULE).allowed).toBe(false);
    clock.now += 1;
    const decision = limiter.hit('a', RULE);

    expect(decision.allowed).toBe(true);
    expect(decision.remaining).toBe(2);
  });

  it('holds at most maxKeys keys: the one that waited longest is dropped', () => {
    const { limiter } = limiterWithClock(3);
    for (const key of ['a', 'b', 'c']) limiter.hit(key, RULE);
    for (let i = 0; i < 3; i++) limiter.hit('a', RULE);

    limiter.hit('d', RULE);

    expect(limiter.size).toBe(3);
    // "a" was the oldest key and is gone: it has a fresh count.
    expect(limiter.hit('a', RULE).remaining).toBe(2);
  });

  it('removes the windows that have ended, so the memory does not grow with the callers', () => {
    const { limiter, clock } = limiterWithClock();
    for (let i = 0; i < 100; i++) limiter.hit(`ip-${i}`, RULE);
    expect(limiter.size).toBe(100);

    clock.now += 61_000;
    limiter.hit('later', RULE);

    expect(limiter.size).toBe(1);
  });
});
