import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type {
  AdminContentList,
  AdminSituation,
  AdminSituationEnabledRequest,
  AdminSituationInput,
  AdminSituationSummary,
} from '@pss/shared';
import {
  AdminRoute,
  CurrentAdmin,
  type AuthenticatedAdmin,
} from '../admin/index.js';
import { ContentIdPipe } from './content-http.js';
import { situationEnabledPipe, situationPipe } from './situations.schemas.js';
import { SituationsService } from './situations.service.js';

/** `/api/admin/situations`, docs/21-admin-situations.md. A situation is hidden, never removed. */
@Controller('admin/situations')
@AdminRoute()
export class SituationsController {
  constructor(private readonly situations: SituationsService) {}

  @Get()
  list(): Promise<AdminContentList<AdminSituationSummary>> {
    return this.situations.list();
  }

  @Get(':id')
  get(@Param('id', new ContentIdPipe()) id: string): Promise<AdminSituation> {
    return this.situations.get(id);
  }

  @Post()
  create(
    @Body(situationPipe) body: AdminSituationInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSituation> {
    return this.situations.create(body, admin.login);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(situationPipe) body: AdminSituationInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSituation> {
    return this.situations.update(id, body, admin.login);
  }

  @Put(':id/enabled')
  setEnabled(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(situationEnabledPipe) body: AdminSituationEnabledRequest,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSituation> {
    return this.situations.setEnabled(id, body.enabled, admin.login);
  }

  /** Hides the situation. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  hide(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<void> {
    return this.situations.hide(id, admin.login);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSituation> {
    return this.situations.restore(id, admin.login);
  }
}
