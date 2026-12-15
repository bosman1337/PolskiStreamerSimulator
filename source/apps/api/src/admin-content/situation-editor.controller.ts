import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type {
  ChoiceAverages,
  ChoiceAveragesRequest,
  SituationEditorChances,
  SituationEditorConfig,
} from '@pss/shared';
import { AdminRoute } from '../admin/index.js';
import { GameSettingsService } from '../game/game-settings.service.js';
import {
  averagesByLevel,
  chancesByLevel,
} from './situation-editor.numbers.js';
import { choiceAveragesPipe } from './situation-editor.schemas.js';

/**
 * `/api/admin/situation-editor`, docs/21-admin-situations.md ("The editor's settings" and
 * "Chances and averages"): what the situation editor reads besides a situation. Both roles may
 * call it: the threshold presets are the superadmin's to change, but an admin writes situations
 * too, so they need them, and the settings API that holds them is the superadmin's alone. A
 * `GET` changes nothing, so no check of the origin; the `POST` of the averages stores nothing
 * either, but is checked like every `POST`.
 */
@Controller('admin/situation-editor')
@AdminRoute()
export class SituationEditorController {
  constructor(private readonly settings: GameSettingsService) {}

  @Get()
  async get(): Promise<SituationEditorConfig> {
    const { thresholdPresets } = await this.settings.other();
    return { thresholdPresets };
  }

  @Get('chances')
  async chances(): Promise<SituationEditorChances> {
    const { version, settings } = await this.settings.current();
    return {
      settingsVersion: version,
      levels: chancesByLevel(settings.equipment),
    };
  }

  /** A `POST` because it carries a draft; it stores nothing, so it answers 200. */
  @Post('averages')
  @HttpCode(HttpStatus.OK)
  async averages(
    @Body(choiceAveragesPipe) draft: ChoiceAveragesRequest,
  ): Promise<ChoiceAverages> {
    const { version, settings } = await this.settings.current();
    return {
      settingsVersion: version,
      levels: averagesByLevel(draft, settings.equipment),
    };
  }
}
