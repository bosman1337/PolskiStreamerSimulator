import { Injectable } from '@nestjs/common';
import type { CareerView, RankingSubmissionRequest } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ValidationException } from '../errors/api-error.js';
import { calculateScore, weeksSurvived } from '../rules/index.js';
import type { LoadedCareer } from './career-access.js';
import { CareerCalls, stateOfLoaded } from './career-calls.js';
import { GameSettingsService } from './game-settings.service.js';
import { nicknameProblem } from './nickname-rules.js';
import { CareerMovedOn } from './step-protocol.js';
import type { StepCall } from './step-record.js';

/**
 * `POST /api/careers/current/ranking` (docs/18-ranking.md): puts an ended career into the table of
 * its settings version, once, with the nick the player typed. It acts on the summary, answers with
 * the whole career and moves the revision like every call that changes a career (CAR-3, CAR-4):
 * `moveCareer` first, then the entry. The score is worked out here, from the state of the career,
 * with the weights and the multiplier of its own settings version, as the summary shows it:
 * nothing about it comes from the request.
 */
@Injectable()
export class RankingSubmissionService {
  constructor(
    private readonly calls: CareerCalls,
    private readonly settings: GameSettingsService,
    private readonly database: DatabaseService,
  ) {}

  submit(
    authorization: string | undefined,
    request: RankingSubmissionRequest,
    streamerMode: boolean,
  ): Promise<CareerView> {
    // NFC, as for the nickname of a career: one code point per letter, so the length and the
    // masking count the same way (docs/rules/rul-7-texts.md). The call is known by this form.
    const nick = request.nick.normalize('NFC');
    const call: StepCall = {
      name: 'ranking',
      revision: request.revision,
      args: { nick },
    };
    return this.calls.answer(authorization, {
      call,
      fits: ['summary'],
      streamerMode,
      run: async (career) => {
        const entry = await this.entryOf(career, nick);
        const step = career.envelope.step;
        await this.calls.commit(
          career,
          call,
          { state: stateOfLoaded(career), step },
          async (tx) => {
            await tx.rankingEntry.create({ data: entry });
          },
        );
      },
    });
  }

  /** The row of the entry, or the refusal: a nick that is not allowed, a career already in. */
  private async entryOf(career: LoadedCareer, nick: string) {
    const { row } = career;
    const step = career.envelope.step;
    if (step.kind !== 'summary') {
      throw new Error('a ranking entry is made on the summary');
    }
    const other = await this.settings.other();
    const problem = nicknameProblem(nick, other);
    if (problem !== null) {
      throw new ValidationException([{ path: 'nick', message: problem }]);
    }
    const existing = await this.database.client.rankingEntry.findUnique({
      where: { careerId: row.id },
      select: { id: true },
    });
    if (existing !== null) {
      // Another call put the career in between this one reading it and now. `runCareerCall` reads
      // the career again: when that call was this very call (a double click), the answer is the
      // current state; otherwise this message is the 409.
      throw new CareerMovedOn('This career is in the ranking already.');
    }
    const { settings } = await this.settings.version(row.settingsVersionId);
    const point = settings.startingPoints.find(
      (candidate) => candidate.id === row.startingPoint,
    );
    if (point === undefined) {
      throw new Error(`the starting point ${row.startingPoint} is gone`);
    }
    const state = stateOfLoaded(career);
    if (state.endReason === null) {
      throw new Error('a career on the summary has ended');
    }
    const survived = weeksSurvived(state.week, step.lastSettlement !== null);
    const score = calculateScore(
      state.stats,
      survived,
      settings.scoreWeights,
      point.scoreMultiplierPercent,
    );
    return {
      careerId: row.id,
      nick,
      score: score.total,
      pointsSubscriptions: score.subscriptions.points,
      pointsMoney: score.money.points,
      pointsEquipment: score.equipment.points,
      pointsWeeks: score.weeks.points,
      multiplierPercent: score.multiplierPercent,
      startingPoint: row.startingPoint,
      finalMoney: state.stats.money,
      finalSubscriptions: state.stats.subscriptions,
      finalMicrophone: state.stats.equipment.microphone,
      finalCamera: state.stats.equipment.camera,
      finalComputer: state.stats.equipment.computer,
      finalMonitor: state.stats.equipment.monitor,
      finalOdklejka: state.stats.odklejka,
      endReason: state.endReason,
      weeksSurvived: survived,
      settingsVersionId: row.settingsVersionId,
    };
  }
}
