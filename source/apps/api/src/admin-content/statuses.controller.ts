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
  AdminStatus,
  AdminStatusInput,
} from '@pss/shared';
import {
  AdminRoute,
  CurrentAdmin,
  type AuthenticatedAdmin,
} from '../admin/index.js';
import { ContentIdPipe } from './content-http.js';
import { statusPipe } from './statuses.schemas.js';
import { StatusesService } from './statuses.service.js';

/** `/api/admin/statuses`, docs/16-admin-content.md. A status is hidden, never removed. */
@Controller('admin/statuses')
@AdminRoute()
export class StatusesController {
  constructor(private readonly statuses: StatusesService) {}

  @Get()
  list(): Promise<AdminContentList<AdminStatus>> {
    return this.statuses.list();
  }

  @Get(':id')
  get(@Param('id', new ContentIdPipe()) id: string): Promise<AdminStatus> {
    return this.statuses.get(id);
  }

  @Post()
  create(
    @Body(statusPipe) body: AdminStatusInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminStatus> {
    return this.statuses.create(body, admin.login);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(statusPipe) body: AdminStatusInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminStatus> {
    return this.statuses.update(id, body, admin.login);
  }

  /** Hides the status. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  hide(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<void> {
    return this.statuses.hide(id, admin.login);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminStatus> {
    return this.statuses.restore(id, admin.login);
  }
}
