import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import type {
  AdminAccount,
  AdminAccountList,
  CreateAdminAccountRequest,
  ResetAdminPasswordRequest,
} from '@pss/shared';
import { ContentIdPipe } from '../admin-content/content-http.js';
import { AdminRoute, Roles } from '../admin/index.js';
import {
  createAccountPipe,
  resetPasswordPipe,
} from './admin-accounts.schemas.js';
import { AdminAccountsService } from './admin-accounts.service.js';

/** `/api/admin/accounts`, docs/22-admin-accounts.md. The superadmin only (docs/10). */
@Controller('admin/accounts')
@AdminRoute()
@Roles('superadmin')
export class AdminAccountsController {
  constructor(private readonly accounts: AdminAccountsService) {}

  @Get()
  list(): Promise<AdminAccountList> {
    return this.accounts.list();
  }

  @Post()
  create(
    @Body(createAccountPipe) body: CreateAdminAccountRequest,
  ): Promise<AdminAccount> {
    return this.accounts.create(body.login, body.password);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Body(resetPasswordPipe) body: ResetAdminPasswordRequest,
    @Param('id', new ContentIdPipe()) id: string,
  ): Promise<AdminAccount> {
    return this.accounts.resetPassword(id, body.password);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id', new ContentIdPipe()) id: string): Promise<void> {
    await this.accounts.remove(id);
  }
}
