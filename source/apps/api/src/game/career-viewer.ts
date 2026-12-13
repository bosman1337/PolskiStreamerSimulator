import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { CareerView } from '@pss/shared';
import { ApiException } from '../errors/api-error.js';
import { ContentError } from '../rules/index.js';
import type { LoadedCareer } from './career-access.js';
import { careerStateOf } from './career-state.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { RankingService } from './ranking.service.js';
import { renderCareer } from './step-view.js';

/**
 * Shows a career as the game draws it. It writes nothing: the pending step was stored by the call
 * that made it, so showing is the same answer as many times as it is asked. Every call that moves
 * a career on answers with this view of the career it left behind.
 */
@Injectable()
export class CareerViewer {
  private readonly logger = new Logger(CareerViewer.name);

  constructor(
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
    private readonly ranking: RankingService,
  ) {}

  /** With `streamerMode` every text of the view is masked. */
  async render(
    loaded: LoadedCareer,
    streamerMode: boolean,
  ): Promise<CareerView> {
    const { row, held, envelope } = loaded;
    const [settings, statuses, maskedWords, ranking] = await Promise.all([
      this.settings.version(row.settingsVersionId),
      this.content.allStatuses(),
      streamerMode ? this.content.maskedWords() : Promise.resolve(null),
      // Only the summary shows the ranking entry of the career.
      envelope.step.kind === 'summary'
        ? this.ranking.entryOf(row.id)
        : Promise.resolve(null),
    ]);
    try {
      return renderCareer({
        career: {
          revision: row.revision,
          nickname: row.nickname,
          gender: row.gender,
          startingPointId: row.startingPoint,
          settingsVersion: row.settingsVersionId,
          state: careerStateOf(
            row,
            held.map((status) => status.statusId),
          ),
        },
        settings: settings.settings,
        step: envelope.step,
        statuses,
        statusCasts: new Map(
          held.map((status) => [status.statusId, status.cast]),
        ),
        ranking,
        maskedWords,
      });
    } catch (error) {
      // A text of the content the view cannot fill is the admin's to fix without a release: 503,
      // and the log says what. Any other error is a bug and stays a 500.
      if (!(error instanceof ContentError)) throw error;
      this.logger.warn(`a career cannot be shown: ${error.message}`);
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'service_unavailable',
        'The career cannot be shown now.',
      );
    }
  }
}
