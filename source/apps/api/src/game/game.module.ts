import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { CareersController } from './careers.controller.js';
import { CareersService } from './careers.service.js';
import { ContentService } from './content.service.js';
import { GameConfigController } from './game-config.controller.js';
import { GameSettingsService } from './game-settings.service.js';
import { NicknameController } from './nickname.controller.js';
import { NicknameService } from './nickname.service.js';
import { RANDOM, SecureRandom } from './secure-random.js';

/**
 * The public game API (docs/08-tech.md, "API"): the start screens' config, the nickname
 * generator and starting a career. The calls about the current career join it with CAR-2…
 */
@Module({
  imports: [DatabaseModule],
  controllers: [GameConfigController, NicknameController, CareersController],
  providers: [
    GameSettingsService,
    ContentService,
    NicknameService,
    CareersService,
    { provide: RANDOM, useClass: SecureRandom },
  ],
  exports: [GameSettingsService, ContentService, CareersService, RANDOM],
})
export class GameModule {}
