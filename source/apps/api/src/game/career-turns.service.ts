import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type {
  CareerView,
  ContinueRequest,
  NextWeekRequest,
  PurchaseRequest,
  SponsorAnswerRequest,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ApiException } from '../errors/api-error.js';
import type { Random } from '../rules/index.js';
import type { LoadedCareer } from './career-access.js';
import {
  CareerCalls,
  guardContent,
  recordEvent,
  recordGranted,
  stateOfLoaded,
} from './career-calls.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { leaveOutcome } from './leave-outcome.js';
import { startNextWeek } from './next-week.js';
import { RANDOM } from './secure-random.js';
import { buyUpgrade, purchaseProblem } from './shop.js';
import { answerSponsor } from './sponsor-turn.js';
import type { StepCall, StoredStep } from './step-record.js';
import type { WeekInput } from './week-steps.js';

type StepOfKind<K extends StoredStep['kind']> = Extract<
  StoredStep,
  { kind: K }
>;

/**
 * The calls that move a career on after the choice (CAR-4): the answer to a sponsor offer, leaving
 * an outcome, buying equipment between streams and starting the next week. Each acts on one kind
 * of step, takes its revision and answers with the whole career (docs/08-tech.md); the rules
 * are pure functions (`sponsor-turn.ts`, `leave-outcome.ts`, `shop.ts`, `next-week.ts`) and
 * this class only reads what they need and stores what they return.
 */
@Injectable()
export class CareerTurnService {
  private readonly logger = new Logger(CareerTurnService.name);

  constructor(
    private readonly calls: CareerCalls,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
    private readonly database: DatabaseService,
    @Inject(RANDOM) private readonly random: Random,
  ) {}

  /** `POST …/sponsor`: accepts or declines the offer of the week. */
  answerSponsor(
    authorization: string | undefined,
    request: SponsorAnswerRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const call: StepCall = {
      name: 'sponsor',
      revision: request.revision,
      args: { accept: request.accept },
    };
    return this.calls.answer(authorization, {
      call,
      fits: ['sponsorOffer'],
      streamerMode,
      run: async (career) => {
        const step = stepOf(career, 'sponsorOffer');
        const [week, statuses] = await Promise.all([
          this.weekOf(career),
          this.content.allStatuses(),
        ]);
        const turn = guardContent(
          this.logger,
          'a sponsor offer cannot be answered',
          'The offer cannot be answered now.',
          () => answerSponsor({ week, statuses, step, accept: request.accept }),
        );
        await this.calls.commit(career, call, turn, async (tx) => {
          await recordEvent(tx, career, {
            kind: request.accept ? 'sponsorAccepted' : 'sponsorDeclined',
            sponsor: { id: step.sponsor.id, name: step.sponsor.name },
          });
          await recordGranted(tx, career, turn.granted);
        });
      },
    });
  }

  /** `POST …/continue`: leaves the outcome for the extra situation, the settlement or the summary. */
  leaveOutcome(
    authorization: string | undefined,
    request: ContinueRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const call: StepCall = {
      name: 'continue',
      revision: request.revision,
      args: {},
    };
    return this.calls.answer(authorization, {
      call,
      fits: ['outcome'],
      streamerMode,
      run: async (career) => {
        const step = stepOf(career, 'outcome');
        const week = await this.weekOf(career);
        const next = guardContent(
          this.logger,
          'an outcome cannot be left',
          'The outcome cannot be left now.',
          () => leaveOutcome(week, step),
        );
        await this.calls.commit(career, call, next);
      },
    });
  }

  /** `POST …/purchase`: buys the next level of one item of equipment. */
  purchase(
    authorization: string | undefined,
    request: PurchaseRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const call: StepCall = {
      name: 'purchase',
      revision: request.revision,
      args: { item: request.item },
    };
    return this.calls.answer(authorization, {
      call,
      fits: ['betweenStreams'],
      streamerMode,
      run: async (career) => {
        const step = stepOf(career, 'betweenStreams');
        const state = stateOfLoaded(career);
        const { settings } = await this.settings.version(
          career.row.settingsVersionId,
        );
        const problem = purchaseProblem(state, request.item, settings);
        if (problem !== null) {
          throw new ApiException(
            HttpStatus.UNPROCESSABLE_ENTITY,
            'unprocessable',
            problem === 'maxLevel'
              ? 'This item is at the maximum level.'
              : 'There is not enough money for this upgrade.',
          );
        }
        // The step stays: the shop is shown again with the new level and the money left.
        const bought = buyUpgrade(state, request.item, settings);
        await this.calls.commit(career, call, { state: bought, step }, (tx) =>
          recordEvent(tx, career, {
            kind: 'purchase',
            item: request.item,
            level: bought.stats.equipment[request.item],
            cost: state.stats.money - bought.stats.money,
          }),
        );
      },
    });
  }

  /** `POST …/next-week`: closes the week and opens the next one. */
  nextWeek(
    authorization: string | undefined,
    request: NextWeekRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const call: StepCall = {
      name: 'next-week',
      revision: request.revision,
      args: {},
    };
    return this.calls.answer(authorization, {
      call,
      fits: ['betweenStreams'],
      streamerMode,
      run: async (career) => {
        stepOf(career, 'betweenStreams');
        const week = await this.weekOf(career);
        const next = guardContent(
          this.logger,
          'the next week cannot be started',
          'The next week cannot be started now.',
          () => startNextWeek(week),
        );
        await this.calls.commit(career, call, next);
      },
    });
  }

  /** What the rules need to open a step: the state, the content, the log and the random source. */
  private async weekOf(career: LoadedCareer): Promise<WeekInput> {
    const [
      settings,
      situations,
      sponsors,
      phrases,
      chatMessages,
      limits,
      history,
    ] = await Promise.all([
      this.settings.version(career.row.settingsVersionId),
      this.content.drawableSituations(),
      this.content.offerableSponsors(),
      this.content.phrases(),
      this.content.chatMessages(),
      this.settings.other(),
      this.database.client.careerLog.findMany({
        where: { careerId: career.row.id },
        orderBy: { stepNumber: 'asc' },
        select: { situationId: true, week: true },
      }),
    ]);
    return {
      state: stateOfLoaded(career),
      settings: settings.settings,
      content: { situations, sponsors, phrases, chatMessages },
      limits,
      nickname: career.row.nickname,
      history,
      random: this.random,
      onChatFault: (fault) =>
        this.logger.warn(`the chat of a step ends: ${fault}`),
    };
  }
}

/** The pending step of a career, of the kind the call acts on (`judgeCall` has checked it). */
function stepOf<K extends StoredStep['kind']>(
  career: LoadedCareer,
  kind: K,
): StepOfKind<K> {
  const { step } = career.envelope;
  if (step.kind !== kind) {
    throw new RangeError(`the call acts on a ${kind}, not on a ${step.kind}`);
  }
  return step as StepOfKind<K>;
}
