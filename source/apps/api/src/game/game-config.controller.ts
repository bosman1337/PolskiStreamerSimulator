import { Controller, Get } from '@nestjs/common';
import type { GameConfig } from '@pss/shared';
import { GameSettingsService } from './game-settings.service.js';

/** `GET /api/config`: what the start screens need (packages/shared, `GameConfig`). */
@Controller('config')
export class GameConfigController {
  constructor(private readonly settings: GameSettingsService) {}

  @Get()
  async config(): Promise<GameConfig> {
    const [current, other] = await Promise.all([
      this.settings.current(),
      this.settings.other(),
    ]);
    return {
      settingsVersion: current.version,
      careerLengthWeeks: current.settings.careerLengthWeeks,
      startingOdklejka: current.settings.startingOdklejka,
      startingPoints: current.settings.startingPoints,
      nicknameMinLength: other.nicknameMinLength,
      nicknameMaxLength: other.nicknameMaxLength,
      supportLink: other.supportLink,
    };
  }
}
