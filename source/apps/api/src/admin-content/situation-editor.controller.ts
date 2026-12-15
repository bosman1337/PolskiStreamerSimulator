import { Controller, Get } from '@nestjs/common';
import type { SituationEditorConfig } from '@pss/shared';
import { AdminRoute } from '../admin/index.js';
import { GameSettingsService } from '../game/game-settings.service.js';

/**
 * `/api/admin/situation-editor`, docs/21-admin-situations.md ("The editor's settings"): what the
 * situation editor reads besides a situation. Both roles may read it: the threshold presets are
 * the superadmin's to change, but an admin writes situations too, so they need them, and the
 * settings API that holds them is the superadmin's alone. A read changes nothing, so no check of
 * the origin.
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
}
