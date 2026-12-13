import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { noStore } from '../admin-content/content-http.js';
import { AdminModule } from '../admin/admin.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { AdminAccountsController } from './admin-accounts.controller.js';
import { AdminAccountsService } from './admin-accounts.service.js';

/**
 * The accounts API of the admin panel (ADM-2, docs/22-admin-accounts.md): the list, a new
 * admin, a new first password and the removal of an admin, for the superadmin only.
 */
@Module({
  imports: [AdminModule, DatabaseModule],
  controllers: [AdminAccountsController],
  providers: [AdminAccountsService],
})
export class AdminAccountsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Before the guard, so its refusals (401, 403) are not cached either.
    consumer.apply(noStore).forRoutes(AdminAccountsController);
  }
}
