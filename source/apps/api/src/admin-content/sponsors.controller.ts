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
  AdminSponsor,
  AdminSponsorInput,
} from '@pss/shared';
import {
  AdminRoute,
  CurrentAdmin,
  type AuthenticatedAdmin,
} from '../admin/index.js';
import { ContentIdPipe } from './content-http.js';
import { sponsorPipe } from './sponsors.schemas.js';
import { SponsorsService } from './sponsors.service.js';

/** `/api/admin/sponsors`, docs/16-admin-content.md. A sponsor is hidden, never removed. */
@Controller('admin/sponsors')
@AdminRoute()
export class SponsorsController {
  constructor(private readonly sponsors: SponsorsService) {}

  @Get()
  list(): Promise<AdminContentList<AdminSponsor>> {
    return this.sponsors.list();
  }

  @Get(':id')
  get(@Param('id', new ContentIdPipe()) id: string): Promise<AdminSponsor> {
    return this.sponsors.get(id);
  }

  @Post()
  create(
    @Body(sponsorPipe) body: AdminSponsorInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSponsor> {
    return this.sponsors.create(body, admin.login);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(sponsorPipe) body: AdminSponsorInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSponsor> {
    return this.sponsors.update(id, body, admin.login);
  }

  /** Hides the sponsor. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  hide(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<void> {
    return this.sponsors.hide(id, admin.login);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminSponsor> {
    return this.sponsors.restore(id, admin.login);
  }
}
