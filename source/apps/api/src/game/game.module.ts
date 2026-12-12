import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CareersController } from './careers.controller.js';
import { CareersService } from './careers.service.js';
import { CareerAccess } from './career-access.js';
import { CareerViewer } from './career-viewer.js';
import { ContentService } from './content.service.js';
import { CurrentCareerService } from './current-career.service.js';
import { GameConfigController } from './game-config.controller.js';
import { GameSettingsService } from './game-settings.service.js';
import { NicknameController } from './nickname.controller.js';
import { NicknameService } from './nickname.service.js';
import { RANDOM, SecureRandom } from './secure-random.js';
import { TakeChoiceService } from './take-choice.service.js';

/**
 * The public game API (docs/08-tech.md, "API"): the start screens' config, the nickname
 * generator, starting a career, showing the current one and taking a choice. The other calls that
 * move it on join with CAR-4.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [GameConfigController, NicknameController, CareersController],
  providers: [
    GameSettingsService,
    ContentService,
    NicknameService,
    CareersService,
    CurrentCareerService,
    CareerAccess,
    CareerViewer,
    TakeChoiceService,
    { provide: RANDOM, useClass: SecureRandom },
  ],
  exports: [
    GameSettingsService,
    ContentService,
    CareersService,
    CurrentCareerService,
    CareerAccess,
    CareerViewer,
    TakeChoiceService,
    RANDOM,
  ],
})
export class GameModule {}
