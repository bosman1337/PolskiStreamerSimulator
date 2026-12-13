import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CareerHousekeepingScheduler } from './career-housekeeping.scheduler.js';
import type { CareerHousekeepingService } from './career-housekeeping.service.js';

const FIRST = 1_000;
const EVERY = 10_000;

let sweep: ReturnType<typeof vi.fn>;
let scheduler: CareerHousekeepingScheduler;

beforeEach(() => {
  vi.useFakeTimers();
  sweep = vi.fn().mockResolvedValue({ deleted: 0, abandonedCareerDays: 30 });
  scheduler = new CareerHousekeepingScheduler({
    sweep,
  } as unknown as CareerHousekeepingService);
});

afterEach(() => {
  scheduler.stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the timer of the sweep of abandoned careers', () => {
  it('does nothing before it is started, and does not sweep at once when it is', async () => {
    await vi.advanceTimersByTimeAsync(EVERY * 3);
    expect(sweep).not.toHaveBeenCalled();

    scheduler.start(EVERY, FIRST);
    expect(sweep).not.toHaveBeenCalled();
  });

  it('sweeps once after the first delay and then at every interval', async () => {
    scheduler.start(EVERY, FIRST);

    await vi.advanceTimersByTimeAsync(FIRST);
    expect(sweep).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(EVERY);
    expect(sweep).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(EVERY * 3);
    expect(sweep).toHaveBeenCalledTimes(5);
  });

  it('is started once: a second start does not add a timer', async () => {
    scheduler.start(EVERY, FIRST);
    scheduler.start(EVERY, FIRST);

    await vi.advanceTimersByTimeAsync(FIRST + EVERY);

    expect(sweep).toHaveBeenCalledTimes(2);
  });

  it('stops: before the first sweep and between two', async () => {
    scheduler.start(EVERY, FIRST);
    scheduler.stop();
    await vi.advanceTimersByTimeAsync(EVERY * 2);
    expect(sweep).not.toHaveBeenCalled();

    scheduler.start(EVERY, FIRST);
    await vi.advanceTimersByTimeAsync(FIRST + EVERY);
    expect(sweep).toHaveBeenCalledTimes(2);
    scheduler.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(EVERY * 3);
    expect(sweep).toHaveBeenCalledTimes(2);
  });

  it('keeps going after a sweep that failed, and logs only the reason', async () => {
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    sweep.mockRejectedValueOnce(new Error('the database is down'));
    scheduler.start(EVERY, FIRST);

    await vi.advanceTimersByTimeAsync(FIRST);
    await vi.advanceTimersByTimeAsync(EVERY);

    expect(sweep).toHaveBeenCalledTimes(2);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      'The sweep of abandoned careers failed: the database is down',
    );
  });

  it('lets a tick that comes while a sweep is still going pass', async () => {
    let finish: () => void = () => undefined;
    sweep.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    scheduler.start(EVERY, FIRST);

    await vi.advanceTimersByTimeAsync(FIRST);
    await vi.advanceTimersByTimeAsync(EVERY * 2);
    expect(sweep).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(EVERY);
    expect(sweep).toHaveBeenCalledTimes(2);
  });
});
