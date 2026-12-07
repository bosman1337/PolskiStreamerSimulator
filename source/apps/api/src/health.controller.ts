import { Controller, Get } from '@nestjs/common';
import type { HealthResponse } from '@pss/shared';
import { readVersion } from './version.js';

@Controller('health')
export class HealthController {
  private readonly version = readVersion();

  @Get()
  check(): HealthResponse {
    return { status: 'ok', version: this.version };
  }
}
