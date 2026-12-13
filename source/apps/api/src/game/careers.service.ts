import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type {
  CareerState,
  CreateCareerRequest,
  GameplaySettings,
  StartingPoint,
} from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ApiException, ValidationException } from '../errors/api-error.js';
import { Prisma, type Career } from '../generated/prisma/client.js';
import { ContentError, type Random } from '../rules/index.js';
import { careerStateColumns } from './career-state.js';
import { hashCareerToken, newCareerToken } from './career-token.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { nicknameProblem } from './nickname-rules.js';
import { RANDOM } from './secure-random.js';
import type { StepEnvelope } from './step-record.js';
import { openWeek } from './week-steps.js';

/** What a new career is made of: the row as stored and the token, which is shown once. */
export interface StartedCareer {
  token: string;
  career: Career;
}

/** The state of a career before its first week is played. */
function startingState(
  settings: GameplaySettings,
  startingPoint: StartingPoint,
): CareerState {
  return {
    week: 1,
    stats: {
      money: startingPoint.money,
      subscriptions: startingPoint.subscriptions,
      odklejka: settings.startingOdklejka,
      equipment: { ...startingPoint.equipment },
    },
    activeEffects: [],
    statusIds: [],
    activeSponsor: null,
    endReason: null,
  };
}

@Injectable()
export class CareersService {
  private readonly logger = new Logger(CareersService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
    @Inject(RANDOM) private readonly random: Random,
  ) {}

  /**
   * Starts a career: checks the request against the settings a career started now plays on,
   * makes the first step of week 1 and stores both in one INSERT, so a career never exists
   * without its pending step. The settings version is bound to the career here and does not
   * change when the superadmin saves a newer one. Only the hash of the token is stored.
   */
  async start(request: CreateCareerRequest): Promise<StartedCareer> {
    const [current, other] = await Promise.all([
      this.settings.current(),
      this.settings.other(),
    ]);

    // NFC, so a letter typed as a letter and a combining mark is one code point: the length
    // and the masking count code points (docs/rules/rul-7-texts.md).
    const nickname = request.nickname.normalize('NFC');
    const problem = nicknameProblem(nickname, other);
    const startingPoint = current.settings.startingPoints.find(
      (point) => point.id === request.startingPointId,
    );
    if (problem !== null || startingPoint === undefined) {
      throw new ValidationException([
        ...(problem === null ? [] : [{ path: 'nickname', message: problem }]),
        ...(startingPoint === undefined
          ? [
              {
                path: 'startingPointId',
                message: 'This starting point does not exist.',
              },
            ]
          : []),
      ]);
    }

    const [situations, sponsors, phrases, chatMessages] = await Promise.all([
      this.content.drawableSituations(),
      this.content.offerableSponsors(),
      this.content.phrases(),
      this.content.chatMessages(),
    ]);
    let opened;
    try {
      opened = openWeek({
        state: startingState(current.settings, startingPoint),
        settings: current.settings,
        content: { situations, sponsors, phrases, chatMessages },
        limits: other,
        nickname,
        history: [],
        random: this.random,
        onChatFault: (fault) =>
          this.logger.warn(`the chat of a first step ends: ${fault}`),
      });
    } catch (error) {
      // Only a fault of the content is the admin's to fix without a release: 503, and the log
      // says which content it was. Any other error is a bug and stays a 500.
      if (!(error instanceof ContentError)) throw error;
      this.logger.warn(`a career cannot be started: ${error.message}`);
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'service_unavailable',
        'A career cannot be started now.',
      );
    }
    const envelope: StepEnvelope = { step: opened.step, madeBy: null };

    const token = newCareerToken();
    const career = await this.database.client.career.create({
      data: {
        tokenHash: hashCareerToken(token),
        nickname,
        gender: request.gender,
        startingPoint: startingPoint.id,
        settingsVersionId: current.version,
        ...careerStateColumns(opened.state, new Date(), null),
        pendingStep: envelope as unknown as Prisma.InputJsonValue,
      },
    });
    return { token, career };
  }
}
