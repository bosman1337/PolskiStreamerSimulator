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
  ContinueRequest,
  CreateCareerResponse,
  NextWeekRequest,
  PurchaseRequest,
  RankingSubmissionRequest,
  SponsorAnswerRequest,
} from '@pss/shared';
import type { Request } from 'express';
import { RateLimit } from '../rate-limit/rate-limit.decorators.js';
import { CareersService } from './careers.service.js';
import { CareerTurnService } from './career-turns.service.js';
import { choicePipe } from './choice-request.schema.js';
import { createCareerPipe } from './create-career.schema.js';
import { CurrentCareerService } from './current-career.service.js';
import { START_CAREER_RATE_LIMIT } from './game-policy.js';
import { rankingSubmissionPipe } from './ranking-requests.schema.js';
import { RankingSubmissionService } from './ranking-submission.service.js';
import {
  continuePipe,
  nextWeekPipe,
  purchasePipe,
  sponsorPipe,
} from './step-requests.schema.js';
import { streamerModeRequested } from './streamer-mode.js';
import { TakeChoiceService } from './take-choice.service.js';

/** The calls about careers: starting one, showing it, and the calls that move it on. */
@Controller('careers')
export class CareersController {
  constructor(
    private readonly careers: CareersService,
    private readonly current: CurrentCareerService,
    private readonly choices: TakeChoiceService,
    private readonly turns: CareerTurnService,
    private readonly rankings: RankingSubmissionService,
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

  /**
   * `POST /api/careers/current/sponsor`: accepts or declines the pending sponsor offer. Accepting
   * applies the terms (they may end the career); either way the next step is the situation of
   * the week, or the summary when the terms ended the career.
   */
  @Post('current/sponsor')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async answerSponsor(
    @Headers('authorization') authorization: string | undefined,
    @Body(sponsorPipe) body: SponsorAnswerRequest,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.turns.answerSponsor(
      authorization,
      body,
      streamerModeRequested(request),
    );
  }

  /**
   * `POST /api/careers/current/continue`: leaves the outcome. The next step is the extra
   * situation, the weekly settlement and the shop, or the summary when the outcome ended the
   * career.
   */
  @Post('current/continue')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async leaveOutcome(
    @Headers('authorization') authorization: string | undefined,
    @Body(continuePipe) body: ContinueRequest,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.turns.leaveOutcome(
      authorization,
      body,
      streamerModeRequested(request),
    );
  }

  /**
   * `POST /api/careers/current/purchase`: buys the next level of one item between streams. The
   * step stays the same, so the player may buy again.
   */
  @Post('current/purchase')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async purchase(
    @Headers('authorization') authorization: string | undefined,
    @Body(purchasePipe) body: PurchaseRequest,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.turns.purchase(
      authorization,
      body,
      streamerModeRequested(request),
    );
  }

  /**
   * `POST /api/careers/current/ranking`: puts the ended career into the ranking with a nick, once
   * (docs/17-ranking.md). The answer is the career, whose summary now holds the entry.
   */
  @Post('current/ranking')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async submitToRanking(
    @Headers('authorization') authorization: string | undefined,
    @Body(rankingSubmissionPipe) body: RankingSubmissionRequest,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.rankings.submit(
      authorization,
      body,
      streamerModeRequested(request),
    );
  }

  /** `POST /api/careers/current/next-week`: closes the week and opens the next one. */
  @Post('current/next-week')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  async nextWeek(
    @Headers('authorization') authorization: string | undefined,
    @Body(nextWeekPipe) body: NextWeekRequest,
    @Req() request: Request,
  ): Promise<CareerView> {
    return this.turns.nextWeek(
      authorization,
      body,
      streamerModeRequested(request),
    );
  }
}
