import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { CareerHousekeepingService } from './career-housekeeping.service.js';

/** How often the sweep runs. The setting counts days, so an hour is far more often than needed. */
export const SWEEP_INTERVAL_MS = 60 * 60 * 1000;

/** The first sweep waits this long after the start: the API answers before it does any work. */
export const FIRST_SWEEP_DELAY_MS = 60 * 1000;

/**
 * Runs the sweep of abandoned careers (CAR-7) on a timer, inside the API: the VPS runs one API
 * container per stack, and the sweep holds a database lock, so a second instance would only skip.
 *
 * `main.ts` starts it; a test that builds the app does not, so no test database is swept behind
 * its back. A failed sweep is logged and tried again at the next tick: it never stops the API.
 */
@Injectable()
export class CareerHousekeepingScheduler implements OnApplicationShutdown {
  private readonly logger = new Logger(CareerHousekeepingScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly housekeeping: CareerHousekeepingService) {}

  /** Starts the timer; a second call changes nothing. */
  start(
    intervalMs: number = SWEEP_INTERVAL_MS,
    firstDelayMs: number = FIRST_SWEEP_DELAY_MS,
  ): void {
    if (this.timer !== undefined) return;
    const tick = () => void this.run();
    const first = setTimeout(() => {
      tick();
      this.timer = setInterval(tick, intervalMs);
      this.timer.unref();
    }, firstDelayMs);
    first.unref();
    this.timer = first;
  }

  stop(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    clearInterval(this.timer);
    this.timer = undefined;
  }

  onApplicationShutdown(): void {
    this.stop();
  }

  /** One run; a run that is still going when the next tick comes makes that tick a no-op. */
  async run(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.housekeeping.sweep();
    } catch (error) {
      // A sweep carries no request values (its only parameters are the cutoff and the batch
      // size), so the reason is logged; never the error object.
      this.logger.error(
        `The sweep of abandoned careers failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
    } finally {
      this.running = false;
    }
  }
}
