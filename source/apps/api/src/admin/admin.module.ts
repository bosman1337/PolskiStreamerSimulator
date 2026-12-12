import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module.js';
import { AdminAuthController } from './admin-auth.controller.js';
import { AdminAuthGuard } from './admin-auth.guard.js';
import { AdminAuthService } from './admin-auth.service.js';
import { AdminOriginGuard } from './admin-origin.guard.js';
import { AdminSessionsService } from './admin-sessions.service.js';
import { Clock, SystemClock } from './clock.js';
import { PasswordService } from './password.service.js';
import { SuperadminBootstrap } from './superadmin-bootstrap.service.js';

/**
 * Authentication of the admin panel (ADM-1, docs/14-admin-auth.md). A module with admin
 * routes imports it and puts `@AdminRoute()` on them.
 */
@Module({
  imports: [DatabaseModule],
  controllers: [AdminAuthController],
  providers: [
    { provide: Clock, useClass: SystemClock },
    PasswordService,
    AdminSessionsService,
    AdminAuthService,
    SuperadminBootstrap,
    AdminAuthGuard,
    AdminOriginGuard,
  ],
  exports: [AdminSessionsService, PasswordService, Clock, AdminAuthGuard],
})
export class AdminModule {}
