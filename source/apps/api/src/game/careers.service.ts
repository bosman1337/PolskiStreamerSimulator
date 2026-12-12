import { Injectable } from '@nestjs/common';
import type { CreateCareerRequest } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import { ValidationException } from '../errors/api-error.js';
import type { Career } from '../generated/prisma/client.js';
import { hashCareerToken, newCareerToken } from './career-token.js';
import { GameSettingsService } from './game-settings.service.js';
import { nicknameProblem } from './nickname-rules.js';

/** What a new career is made of: the row as stored and the token, which is shown once. */
export interface StartedCareer {
  token: string;
  career: Career;
}

@Injectable()
export class CareersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
  ) {}

  /**
   * Starts a career: checks the request against the settings a career started now plays on,
   * and stores the starting state. The settings version is bound to the career here and does
   * not change when the superadmin saves a newer one. Only the hash of the token is stored.
   */
  async start(request: CreateCareerRequest): Promise<StartedCareer> {
    const [current, other] = await Promise.all([
      this.settings.current(),
      this.settings.other(),
    ]);

    const nickname = request.nickname;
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

    const token = newCareerToken();
    const career = await this.database.client.career.create({
      data: {
        tokenHash: hashCareerToken(token),
        nickname,
        gender: request.gender,
        startingPoint: startingPoint.id,
        settingsVersionId: current.version,
        money: startingPoint.money,
        subscriptions: startingPoint.subscriptions,
        microphoneLevel: startingPoint.equipment.microphone,
        cameraLevel: startingPoint.equipment.camera,
        computerLevel: startingPoint.equipment.computer,
        monitorLevel: startingPoint.equipment.monitor,
        odklejka: current.settings.startingOdklejka,
      },
    });
    return { token, career };
  }
}
