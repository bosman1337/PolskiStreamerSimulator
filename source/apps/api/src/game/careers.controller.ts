import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import type {
  CareerView,
  CreateCareerRequest,
  CreateCareerResponse,
} from '@pss/shared';
import type { Request } from 'express';
import { RateLimit } from '../rate-limit/rate-limit.decorators.js';
import { CareersService } from './careers.service.js';
import { createCareerPipe } from './create-career.schema.js';
import { CurrentCareerService } from './current-career.service.js';
import { START_CAREER_RATE_LIMIT } from './game-policy.js';
import { streamerModeRequested } from './streamer-mode.js';

/** The calls about careers. The calls that move the current career on come with CAR-3 and CAR-4. */
@Controller('careers')
export class CareersController {
  constructor(
    private readonly careers: CareersService,
    private readonly current: CurrentCareerService,
  ) {}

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

  /**
   * `GET /api/careers/current`: the career of the token and the step it has to take next. It
   * is the state of one player, so it is never cached or shared. With `x-streamer-mode: 1`
   * every text in it is masked.
   */
  @Get('current')
  @Header('Cache-Control', 'no-store')
  async show(
    @Headers('authorization') authorization: string | undefined,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.current.view(authorization, streamerModeRequested(request));
  }
}
