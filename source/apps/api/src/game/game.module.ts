import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CareersController } from './careers.controller.js';
import { CareersService } from './careers.service.js';
import { ContentService } from './content.service.js';
import { CurrentCareerService } from './current-career.service.js';
import { GameConfigController } from './game-config.controller.js';
import { GameSettingsService } from './game-settings.service.js';
import { NicknameController } from './nickname.controller.js';
import { NicknameService } from './nickname.service.js';
import { RANDOM, SecureRandom } from './secure-random.js';

/**
 * The public game API (docs/08-tech.md, "API"): the start screens' config, the nickname
 * generator, starting a career and showing the current one. The calls that move it on join
 * with CAR-3 and CAR-4.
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
    { provide: RANDOM, useClass: SecureRandom },
  ],
  exports: [
    GameSettingsService,
    ContentService,
    CareersService,
    CurrentCareerService,
    RANDOM,
  ],
})
export class GameModule {}
