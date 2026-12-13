import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Put,
  Res,
} from '@nestjs/common';
import type {
  AdminOtherSettings,
  GameplaySettingsVersion,
  GameplaySettingsVersionList,
  OtherSettings,
  SaveGameplaySettingsRequest,
} from '@pss/shared';
import type { Response } from 'express';
import {
  AdminRoute,
  type AuthenticatedAdmin,
  CurrentAdmin,
  Roles,
} from '../admin/index.js';
import { AdminSettingsService } from './admin-settings.service.js';
import { saveGameplaySettingsPipe } from './gameplay-settings.schemas.js';
import { otherSettingsPipe } from './other-settings.schemas.js';

/** `/api/admin/settings`, docs/17-admin-settings.md. The superadmin only (docs/10). */
@Controller('admin/settings')
@AdminRoute()
@Roles('superadmin')
export class AdminSettingsController {
  constructor(private readonly settings: AdminSettingsService) {}

  @Get('gameplay')
  current(): Promise<GameplaySettingsVersion> {
    return this.settings.current();
  }

  @Get('gameplay/versions')
  versions(): Promise<GameplaySettingsVersionList> {
    return this.settings.versions();
  }

  /** 201 with the new version, or 200 with the current one when nothing changed. */
  @Post('gameplay')
  async save(
    @Body(saveGameplaySettingsPipe) body: SaveGameplaySettingsRequest,
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Res({ passthrough: true }) response: Response,
  ): Promise<GameplaySettingsVersion> {
    const saved = await this.settings.save(body, admin);
    if (!saved.created) response.status(HttpStatus.OK);
    return saved.version;
  }

  @Get('other')
  other(): Promise<AdminOtherSettings> {
    return this.settings.other();
  }

  @Put('other')
  saveOther(
    @Body(otherSettingsPipe) body: OtherSettings,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminOtherSettings> {
    return this.settings.saveOther(body, admin);
  }
}
