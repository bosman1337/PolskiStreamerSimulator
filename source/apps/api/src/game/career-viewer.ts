import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { CareerView, Status, StatusId } from '@pss/shared';
import { ApiException } from '../errors/api-error.js';
import { castNamesUsed, ContentError, type Cast } from '../rules/index.js';
import type { Career } from '../generated/prisma/client.js';
import type { HeldStatus, LoadedCareer } from './career-access.js';
import { careerStateOf } from './career-state.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { drawNamedCast } from './named-cast.js';
import { RankingService } from './ranking.service.js';
import { seededRandom } from './seeded-random.js';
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
      const { casts: statusCasts, shown: shownStatuses } =
        await this.castsOfHeld(row, held, statuses);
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
        statuses: shownStatuses,
        statusCasts,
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

  /**
   * The names each held status's description is filled with: the cast stored when the career got
   * the status. A description an admin edited since can use a name that cast lacks (a `{{nazwa}}`
   * added later); the career must still be shown, so the missing names are drawn now, with the
   * stored cast as the start, from a draw seeded by the career and the status: the same names on
   * every view, and nothing is written (a view writes nothing). The names the cast has stay.
   *
   * A career that got a status keeps being shown, so a name the content cannot give (the phrase
   * list is too small for the limits, or lacks a kind: the settings allow it) does not stop the
   * view: that status is shown with its name and effects and an empty description, which comes
   * back by itself when the phrases, the limits or the description change. One warning for the
   * status on each view; the reason is the generator's, which never holds a name. Only this draw
   * is excused: any other fault of a text is still a `ContentError` of the view (a 503), and so is
   * the draw when a step grants the status (rul-7, call 10).
   */
  private async castsOfHeld(
    row: Career,
    held: readonly HeldStatus[],
    statuses: ReadonlyMap<StatusId, Status>,
  ): Promise<{
    casts: Map<StatusId, Cast>;
    shown: ReadonlyMap<StatusId, Status>;
  }> {
    const casts = new Map(held.map((status) => [status.statusId, status.cast]));
    const lacking = held.filter((status) => {
      const known = statuses.get(status.statusId);
      return (
        known !== undefined &&
        castNamesUsed([known.description]).some(
          (name) => status.cast[name] === undefined,
        )
      );
    });
    if (lacking.length === 0) return { casts, shown: statuses };
    const [phrases, limits] = await Promise.all([
      this.content.phrases(),
      this.settings.other(),
    ]);
    const shown = new Map(statuses);
    for (const status of lacking) {
      const known = statuses.get(status.statusId)!;
      try {
        casts.set(
          status.statusId,
          drawNamedCast(
            `status ${status.statusId}`,
            [known.description],
            {
              phrases,
              nickname: row.nickname,
              limits,
              random: seededRandom(`${row.id}:${status.statusId}`),
            },
            status.cast,
          ),
        );
      } catch (error) {
        if (!(error instanceof ContentError)) throw error;
        // `drawNamedCast` names the status and keeps the generator's own error as the cause.
        const reason =
          error.cause instanceof ContentError ? error.cause.message : 'a fault';
        this.logger.warn(
          `status ${status.statusId}: description cannot be filled (${reason})`,
        );
        shown.set(status.statusId, { ...known, description: '' });
      }
    }
    return { casts, shown };
  }
}
