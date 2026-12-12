export interface RateLimitRule {
  /** How many calls one caller may make in a window. */
  max: number;
  windowMs: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Whole seconds until the window ends. */
  resetSeconds: number;
}

interface Window {
  count: number;
  resetAt: number;
}

/**
 * A fixed-window counter per key, in memory. The API runs as one process per stack, so one
 * process is the whole picture; a restart empties the counters, which only gives callers a
 * fresh window. The number of keys is bounded: when it is reached, the key that has been
 * waiting longest is dropped, so a flood of addresses cannot use up the memory.
 */
export class RateLimiter {
  private readonly windows = new Map<string, Window>();
  private lastSweep: number;

  constructor(
    private readonly maxKeys = 50_000,
    private readonly now: () => number = Date.now,
  ) {
    this.lastSweep = now();
  }

  /** Counts one call of `key` and says whether it is within the rule. */
  hit(key: string, rule: RateLimitRule): RateLimitDecision {
    const now = this.now();
    this.sweepOccasionally(now, rule.windowMs);

    let window = this.windows.get(key);
    if (window === undefined || window.resetAt <= now) {
      window = { count: 0, resetAt: now + rule.windowMs };
      // Delete first, so a renewed window goes to the end of the order.
      this.windows.delete(key);
      this.windows.set(key, window);
      this.dropOldestOverTheLimit();
    }
    window.count += 1;

    return {
      allowed: window.count <= rule.max,
      limit: rule.max,
      remaining: Math.max(rule.max - window.count, 0),
      resetSeconds: Math.max(Math.ceil((window.resetAt - now) / 1000), 1),
    };
  }

  /** The number of keys held; for tests and for watching memory. */
  get size(): number {
    return this.windows.size;
  }

  private dropOldestOverTheLimit(): void {
    while (this.windows.size > this.maxKeys) {
      const oldest = this.windows.keys().next();
      if (oldest.done === true) return;
      this.windows.delete(oldest.value);
    }
  }

  /** Removes the windows that have ended, at most once per window length. */
  private sweepOccasionally(now: number, windowMs: number): void {
    if (now - this.lastSweep < windowMs) return;
    this.lastSweep = now;
    for (const [key, window] of this.windows) {
      if (window.resetAt <= now) this.windows.delete(key);
    }
  }
}
