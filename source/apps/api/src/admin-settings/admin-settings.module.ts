import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { noStore } from '../admin-content/content-http.js';
import { AdminModule } from '../admin/admin.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { AdminSettingsController } from './admin-settings.controller.js';
import { AdminSettingsService } from './admin-settings.service.js';

/**
 * The settings API of the admin panel (ADM-4, docs/17-admin-settings.md): the versions of the
 * gameplay settings and the other settings, for the superadmin only.
 */
@Module({
  imports: [AdminModule, DatabaseModule],
  controllers: [AdminSettingsController],
  providers: [AdminSettingsService],
})
export class AdminSettingsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Before the guard, so its refusals (401, 403) are not cached either.
    consumer.apply(noStore).forRoutes(AdminSettingsController);
  }
}
