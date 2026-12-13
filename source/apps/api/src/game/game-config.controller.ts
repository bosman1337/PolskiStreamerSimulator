import { Controller, Get, Req } from '@nestjs/common';
import type { GameConfig } from '@pss/shared';
import type { Request } from 'express';
import { maskText } from '../rules/index.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';
import { streamerModeRequested } from './streamer-mode.js';

/**
 * `GET /api/config`: what the start screens need (packages/shared, `GameConfig`). With
 * streamer-friendly mode on (`x-streamer-mode: 1`) the names of the starting points are masked
 * word by word, as in the view of a career: unmasked text never reaches a streamer's browser
 * (docs/08-tech.md).
 */
@Controller('config')
export class GameConfigController {
  constructor(
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
  ) {}

  @Get()
  async config(@Req() request: Request): Promise<GameConfig> {
    const [current, other, maskedWords] = await Promise.all([
      this.settings.current(),
      this.settings.other(),
      streamerModeRequested(request)
        ? this.content.maskedWords()
        : Promise.resolve(null),
    ]);
    return {
      settingsVersion: current.version,
      careerLengthWeeks: current.settings.careerLengthWeeks,
      startingOdklejka: current.settings.startingOdklejka,
      startingPoints:
        maskedWords === null
          ? current.settings.startingPoints
          : current.settings.startingPoints.map((point) => ({
              ...point,
              name: maskText(point.name, maskedWords),
            })),
      nicknameMinLength: other.nicknameMinLength,
      nicknameMaxLength: other.nicknameMaxLength,
      supportLink: other.supportLink,
    };
  }
}
