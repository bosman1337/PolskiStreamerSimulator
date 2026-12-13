import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CareersController } from './careers.controller.js';
import { CareersService } from './careers.service.js';
import { CareerAccess } from './career-access.js';
import { CareerCalls } from './career-calls.js';
import { CareerHousekeepingScheduler } from './career-housekeeping.scheduler.js';
import { CareerHousekeepingService } from './career-housekeeping.service.js';
import { CareerTurnService } from './career-turns.service.js';
import { CareerViewer } from './career-viewer.js';
import { ContentService } from './content.service.js';
import { CurrentCareerService } from './current-career.service.js';
import { GameConfigController } from './game-config.controller.js';
import { GameSettingsService } from './game-settings.service.js';
import { NicknameController } from './nickname.controller.js';
import { NicknameService } from './nickname.service.js';
import { RankingController } from './ranking.controller.js';
import { RankingService } from './ranking.service.js';
import { RankingSubmissionService } from './ranking-submission.service.js';
import { RANDOM, SecureRandom } from './secure-random.js';
import { TakeChoiceService } from './take-choice.service.js';

/**
 * The public game API (docs/08-tech.md, "API"): the start screens' config, the nickname
 * generator, starting a career, showing the current one and the calls that move it on: the
 * choice, the sponsor answer, `continue`, the purchase and `next-week`, and the ranking: the
 * submission of an ended career and the table. The housekeeping of abandoned careers (CAR-7) runs
 * from here as well.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [
    GameConfigController,
    NicknameController,
    CareersController,
    RankingController,
  ],
  providers: [
    GameSettingsService,
    ContentService,
    NicknameService,
    CareersService,
    CurrentCareerService,
    CareerAccess,
    CareerViewer,
    CareerCalls,
    TakeChoiceService,
    CareerTurnService,
    CareerHousekeepingService,
    CareerHousekeepingScheduler,
    RankingService,
    RankingSubmissionService,
    { provide: RANDOM, useClass: SecureRandom },
  ],
  exports: [
    GameSettingsService,
    ContentService,
    CareersService,
    CurrentCareerService,
    CareerAccess,
    CareerViewer,
    CareerCalls,
    TakeChoiceService,
    CareerTurnService,
    CareerHousekeepingService,
    CareerHousekeepingScheduler,
    RankingService,
    RankingSubmissionService,
    RANDOM,
  ],
})
export class GameModule {}
