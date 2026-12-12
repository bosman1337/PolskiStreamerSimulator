import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { CareerView, ChoiceRequest } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ApiException, ValidationException } from '../errors/api-error.js';
import { ContentError, type Random } from '../rules/index.js';
import { CareerAccess, type LoadedCareer } from './career-access.js';
import { runCareerCall } from './career-call.js';
import { moveCareer } from './career-moves.js';
import { careerStateOf } from './career-state.js';
import { takeChoice, type ChoiceTurn } from './choice-turn.js';
import { blockersOf } from './choice-policy.js';
import { CareerViewer } from './career-viewer.js';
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
    private readonly access: CareerAccess,
    private readonly viewer: CareerViewer,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
    private readonly database: DatabaseService,
    @Inject(RANDOM) private readonly random: Random,
  ) {}

  /**
   * Answers with the career after the choice. A repeat of the call that made the current step,
   * a double click included, gets the same answer without running again; any other call that
   * does not fit is 409 (`runCareerCall`).
   */
  async take(
    authorization: string | undefined,
    request: ChoiceRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const call: StepCall = {
      name: 'choice',
      revision: request.revision,
      args: { choiceId: request.choiceId },
    };
    const result = await runCareerCall({
      call,
      fits: ['situation'],
      read: () => this.access.find(authorization),
      run: (career) => this.run(career, call),
    });
    const loaded = result.ran
      ? await this.access.find(authorization)
      : result.career;
    return this.viewer.render(loaded, streamerMode);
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
    const state = careerStateOf(
      row,
      career.held.map((held) => held.statusId),
    );
    if (blockersOf(choice, state).length > 0) {
      throw new ApiException(
        HttpStatus.UNPROCESSABLE_ENTITY,
        'unprocessable',
        'This choice cannot be taken now.',
      );
    }

    const [settings, statuses, phrases, limits] = await Promise.all([
      this.settings.version(row.settingsVersionId),
      this.content.allStatuses(),
      this.content.phrases(),
      this.settings.other(),
    ]);
    let turn: ChoiceTurn;
    try {
      turn = takeChoice({
        state,
        settings: settings.settings,
        statuses,
        step,
        choice,
        nickname: row.nickname,
        phrases,
        limits,
        random: this.random,
      });
    } catch (error) {
      // A status whose description the content cannot fill is the admin's to fix without a
      // release: 503, nothing stored, and the log says which status. Any other error is a bug.
      if (!(error instanceof ContentError)) throw error;
      this.logger.warn(`a choice cannot be taken: ${error.message}`);
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'service_unavailable',
        'The choice cannot be taken now.',
      );
    }

    await this.database.client.$transaction(async (tx) => {
      // The move is the FIRST write: a racing call waits on this update and loses on the
      // revision here, before it can reach the unique key of the log (career-moves.ts).
      await moveCareer(tx, {
        careerId: row.id,
        revision: career.revision,
        state: turn.state,
        step: turn.step,
        call,
        now: new Date(),
        endedAt: row.endedAt,
      });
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
      if (turn.granted.length > 0) {
        await tx.careerStatus.createMany({
          data: turn.granted.map((granted) => ({
            careerId: row.id,
            statusId: granted.statusId,
            acquiredWeek: row.week,
            castNames: granted.cast as unknown as Prisma.InputJsonValue,
          })),
        });
      }
    });
  }
}
