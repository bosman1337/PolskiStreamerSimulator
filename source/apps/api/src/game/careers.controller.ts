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
  ChoiceRequest,
  CreateCareerRequest,
  CreateCareerResponse,
} from '@pss/shared';
import type { Request } from 'express';
import { RateLimit } from '../rate-limit/rate-limit.decorators.js';
import { CareersService } from './careers.service.js';
import { choicePipe } from './choice-request.schema.js';
import { createCareerPipe } from './create-career.schema.js';
import { CurrentCareerService } from './current-career.service.js';
import { START_CAREER_RATE_LIMIT } from './game-policy.js';
import { streamerModeRequested } from './streamer-mode.js';
import { TakeChoiceService } from './take-choice.service.js';

/** The calls about careers. The calls that move the career on from CAR-4 join the choice here. */
@Controller('careers')
export class CareersController {
  constructor(
    private readonly careers: CareersService,
    private readonly current: CurrentCareerService,
    private readonly choices: TakeChoiceService,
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

  /**
   * `POST /api/careers/current/choice`: takes a choice of the pending situation and answers with
   * the career, whose pending step is now the outcome. A repeat of the call gets the same answer.
   */
  @Post('current/choice')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async choose(
    @Headers('authorization') authorization: string | undefined,
    @Body(choicePipe) body: ChoiceRequest,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.choices.take(
      authorization,
      body,
      streamerModeRequested(request),
    );
  }
}
