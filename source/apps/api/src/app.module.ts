import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module.js';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { GameModule } from './game/game.module.js';
import { HealthController } from './health.controller.js';
import { HttpModule } from './http/http.module.js';

@Module({
  imports: [ConfigModule, DatabaseModule, HttpModule, AdminModule, GameModule],
  controllers: [HealthController],
})
export class AppModule {}
