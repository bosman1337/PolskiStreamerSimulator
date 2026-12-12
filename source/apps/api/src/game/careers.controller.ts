import {
  Body,
  Controller,
  Header,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import type { CreateCareerRequest, CreateCareerResponse } from '@pss/shared';
import { RateLimit } from '../rate-limit/rate-limit.decorators.js';
import { CareersService } from './careers.service.js';
import { createCareerPipe } from './create-career.schema.js';
import { START_CAREER_RATE_LIMIT } from './game-policy.js';

/** The calls about careers. Those about the current career come with CAR-2 and later. */
@Controller('careers')
export class CareersController {
  constructor(private readonly careers: CareersService) {}

  /**
   * `POST /api/careers`: starts a career and answers with its token, the only time it is sent.
   * The answer is never cached, since it holds a secret.
   */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Header('Cache-Control', 'no-store')
  @RateLimit(START_CAREER_RATE_LIMIT)
  async start(
    @Body(createCareerPipe) body: CreateCareerRequest,
  ): Promise<CreateCareerResponse> {
    const { token } = await this.careers.start(body);
    return { token };
  }
}
