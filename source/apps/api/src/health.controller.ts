import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { HealthResponse } from '@pss/shared';
import type { Response } from 'express';
import { DatabaseService } from './database/database.service.js';
import { SkipRateLimit } from './rate-limit/rate-limit.decorators.js';
import { readVersion } from './version.js';

/** Compose and the deploy workflow call this often; it is never rate limited. */
@SkipRateLimit()
@Controller('health')
export class HealthController {
  private readonly version = readVersion();

  constructor(private readonly database: DatabaseService) {}

  /**
   * 200 when the database answers, 503 when it does not. The body is the status report
   * in both cases, not the error format of the other routes: Compose and the deploy
   * workflow read the status code, and this body says what is down.
   */
  @Get()
  async check(
    @Res({ passthrough: true }) response: Response,
  ): Promise<HealthResponse> {
    const up = await this.database.isUp();
    if (!up) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: up ? 'ok' : 'error',
      version: this.version,
      database: up ? 'up' : 'down',
    };
  }
}
