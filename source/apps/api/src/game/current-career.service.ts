import { Injectable } from '@nestjs/common';
import type { CareerView } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { careerStateOf } from './career-state.js';
import { hashCareerToken } from './career-token.js';
import { noCareer, readCareerToken } from './career-token-auth.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { readEnvelope } from './step-record.js';
import { renderCareer } from './step-view.js';

/**
 * Reads the career a token belongs to and shows it (`GET /api/careers/current`). It writes
 * nothing: the pending step was stored by the call that made it, so reading is the same answer
 * as many times as it is asked.
 */
@Injectable()
export class CurrentCareerService {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
  ) {}

  /**
   * The state and the pending step of the career of this `Authorization` header. A header that
   * is missing, is not a career token or names no career is 401, all with one answer. A career
   * that has ended is shown too: its pending step is the summary.
   */
  async view(
    authorization: string | undefined,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const token = readCareerToken(authorization);
    if (token === null) throw noCareer();
    const career = await this.database.client.career.findUnique({
      where: { tokenHash: hashCareerToken(token) },
      include: {
        statuses: { orderBy: [{ createdAt: 'asc' }, { statusId: 'asc' }] },
      },
    });
    if (career === null) throw noCareer();

    const [settings, statuses, maskedWords] = await Promise.all([
      this.settings.version(career.settingsVersionId),
      this.content.allStatuses(),
      streamerMode ? this.content.maskedWords() : Promise.resolve(null),
    ]);
    // A career that has no step is a bug of an earlier release (careers of CAR-1 on dev), not
    // something to repair here: it fails loudly and CAR-7 deletes such careers.
    const { step } = readEnvelope(career.pendingStep);
    return renderCareer({
      career: {
        revision: career.revision,
        nickname: career.nickname,
        gender: career.gender,
        startingPointId: career.startingPoint,
        settingsVersion: career.settingsVersionId,
        state: careerStateOf(
          career,
          career.statuses.map((held) => held.statusId),
        ),
      },
      settings: settings.settings,
      step,
      statuses,
      // Statuses keep the names of their descriptions from CAR-3 on.
      statusCasts: new Map(),
      // Ranking entries come with CAR-5.
      ranking: null,
      maskedWords,
    });
  }
}
