import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { CareerView, ChoiceRequest } from '@pss/shared';
import type { Prisma } from '../generated/prisma/client.js';
import { ApiException, ValidationException } from '../errors/api-error.js';
import type { Random } from '../rules/index.js';
import type { LoadedCareer } from './career-access.js';
import {
  CareerCalls,
  guardContent,
  recordGranted,
  stateOfLoaded,
} from './career-calls.js';
import { takeChoice } from './choice-turn.js';
import { blockersOf } from './choice-policy.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { RANDOM } from './secure-random.js';
import type { StepCall } from './step-record.js';

/**
 * `POST /api/careers/current/choice`: the player takes a choice of the pending situation. The
 * cost is paid, the check rolled, the effects applied and the outcome stored with the career
 * before it is answered, so asking again never rolls again (docs/08-tech.md).
 */
@Injectable()
export class TakeChoiceService {
  private readonly logger = new Logger(TakeChoiceService.name);

  constructor(
    private readonly calls: CareerCalls,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
    @Inject(RANDOM) private readonly random: Random,
  ) {}

  /**
   * Answers with the career after the choice. A repeat of the call that made the current step,
   * a double click included, gets the same answer without running again; any other call that
   * does not fit is 409 (`runCareerCall`).
   */
  take(
    authorization: string | undefined,
    request: ChoiceRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const call: StepCall = {
      name: 'choice',
      revision: request.revision,
      args: { choiceId: request.choiceId },
    };
    return this.calls.answer(authorization, {
      call,
      fits: ['situation'],
      streamerMode,
      run: (career) => this.run(career, call),
    });
  }

  private async run(career: LoadedCareer, call: StepCall): Promise<void> {
    const { row, envelope } = career;
    const { step } = envelope;
    if (step.kind !== 'situation') {
      throw new RangeError('a choice is taken on a situation');
    }
    const choice = step.situation.choices.find(
      (candidate) => candidate.id === call.args.choiceId,
    );
    if (choice === undefined) {
      throw new ValidationException([
        {
          path: 'choiceId',
          message: 'This choice does not belong to the situation.',
        },
      ]);
    }
    const state = stateOfLoaded(career);
    if (blockersOf(choice, state).length > 0) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'unprocessable',
        'This choice cannot be taken now.',
      );
    }

    const [settings, statuses, phrases, chatMessages, limits] =
      await Promise.all([
        this.settings.version(row.settingsVersionId),
        this.content.allStatuses(),
        this.content.phrases(),
        this.content.chatMessages(),
        this.settings.other(),
      ]);
    // A status whose description the content cannot fill is the admin's to fix without a
    // release: 503, nothing stored, and the log says which status.
    const turn = guardContent(
      this.logger,
      'a choice cannot be taken',
      'The choice cannot be taken now.',
      () =>
        takeChoice({
          state,
          settings: settings.settings,
          statuses,
          step,
          choice,
          nickname: row.nickname,
          phrases,
          chatMessages,
          limits,
          random: this.random,
          onChatFault: (fault) =>
            this.logger.warn(`the chat of an outcome ends: ${fault}`),
        }),
    );

    await this.calls.commit(career, call, turn, async (tx) => {
      // The choice may have been deleted since the situation was drawn (an edit in the panel
      // replaces the choices of a situation): the log then keeps no reference to it.
      const stillThere = await tx.choice.findUnique({
        where: { id: choice.id },
        select: { id: true },
      });
      const last = await tx.careerLog.aggregate({
        where: { careerId: row.id },
        _max: { stepNumber: true },
      });
      const { check } = turn.step;
      await tx.careerLog.create({
        data: {
          careerId: row.id,
          stepNumber: (last._max.stepNumber ?? 0) + 1,
          week: row.week,
          situationId: step.situation.id,
          choiceId: stillThere === null ? null : choice.id,
          roll: check === null ? null : check.roll,
          modifier: check === null ? 0 : check.modifier,
          threshold: check === null ? null : check.threshold,
          resultTier: check === null ? null : check.tier,
          cost: choice.cost,
          outcome: turn.step as unknown as Prisma.InputJsonValue,
        },
      });
      await recordGranted(tx, career, turn.granted);
    });
  }
}
