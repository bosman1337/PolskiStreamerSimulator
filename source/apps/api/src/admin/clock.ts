import { Injectable } from '@nestjs/common';

/**
 * The time, injected so a test can move it (a lock that runs out, a session that goes idle)
 * instead of waiting for it.
 */
export abstract class Clock {
  abstract now(): Date;
}

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}
