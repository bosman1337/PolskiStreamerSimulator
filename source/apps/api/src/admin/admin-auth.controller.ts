import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type {
  AdminChangePasswordRequest,
  AdminLoginRequest,
  AdminSession,
} from '@pss/shared';
import type { Request, Response } from 'express';
import { RateLimit } from '../rate-limit/rate-limit.decorators.js';
import { loginPipe, passwordPipe } from './admin-auth.schemas.js';
import { AdminAuthService, toAdminSession } from './admin-auth.service.js';
import { AdminOriginGuard } from './admin-origin.guard.js';
import {
  CHANGE_PASSWORD_RATE_LIMIT,
  LOGIN_RATE_LIMIT,
} from './admin-policy.js';
import { AdminRoute, CurrentAdmin } from './admin-route.js';
import { AllowPasswordChangePending } from './admin-metadata.js';
import {
  AdminSessionsService,
  type AuthenticatedAdmin,
  type IssuedSession,
} from './admin-sessions.service.js';
import {
  clearedSessionCookie,
  readSessionToken,
  sessionCookie,
} from './session-cookie.js';

/** The calls of docs/14-admin-auth.md. */
@Controller('admin/auth')
@UseGuards(AdminOriginGuard)
export class AdminAuthController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly sessions: AdminSessionsService,
  ) {}

  private setCookie(response: Response, issued: IssuedSession): void {
    response.setHeader(
      'Set-Cookie',
      sessionCookie(issued.token, issued.maxAgeSeconds, this.auth.secureCookie),
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @RateLimit(LOGIN_RATE_LIMIT)
  async login(
    @Body(loginPipe) body: AdminLoginRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AdminSession> {
    const signedIn = await this.auth.login(body.login, body.password);
    this.setCookie(response, signedIn.issued);
    return signedIn.session;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readSessionToken(request.headers.cookie);
    if (token !== undefined) await this.sessions.end(token);
    response.setHeader(
      'Set-Cookie',
      clearedSessionCookie(this.auth.secureCookie),
    );
  }

  @Get('me')
  @AdminRoute()
  @AllowPasswordChangePending()
  me(@CurrentAdmin() admin: AuthenticatedAdmin): AdminSession {
    return toAdminSession(admin);
  }

  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit(CHANGE_PASSWORD_RATE_LIMIT)
  @AdminRoute()
  @AllowPasswordChangePending()
  async changePassword(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body(passwordPipe) body: AdminChangePasswordRequest,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AdminSession> {
    const signedIn = await this.auth.changePassword(
      admin,
      body.currentPassword,
      body.newPassword,
    );
    this.setCookie(response, signedIn.issued);
    return signedIn.session;
  }
}
