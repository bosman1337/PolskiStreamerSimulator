import { Module } from '@nestjs/common';
import { AdminAccountsModule } from './admin-accounts/admin-accounts.module.js';
import { AdminContentModule } from './admin-content/admin-content.module.js';
import { AdminRankingModule } from './admin-ranking/admin-ranking.module.js';
import { AdminSettingsModule } from './admin-settings/admin-settings.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { GameModule } from './game/game.module.js';
import { HealthController } from './health.controller.js';
import { HttpModule } from './http/http.module.js';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    HttpModule,
    AdminModule,
    AdminAccountsModule,
    AdminContentModule,
    AdminRankingModule,
    AdminSettingsModule,
    GameModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
