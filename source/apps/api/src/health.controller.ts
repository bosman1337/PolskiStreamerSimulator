import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import type { HealthResponse } from '@pss/shared';
import { DatabaseService } from './database/database.service.js';
import { readVersion } from './version.js';

@Controller('health')
export class HealthController {
  private readonly version = readVersion();

  constructor(private readonly database: DatabaseService) {}

  /** 200 when the database answers, 503 when it does not. */
  @Get()
  async check(): Promise<HealthResponse> {
    if (await this.database.isUp()) {
      return { status: 'ok', version: this.version, database: 'up' };
    }
    const body: HealthResponse = {
      status: 'error',
      version: this.version,
      database: 'down',
    };
    throw new ServiceUnavailableException(body);
  }
}
