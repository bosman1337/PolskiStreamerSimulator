import { Module } from '@nestjs/common';
import { ConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health.controller.js';
import { HttpModule } from './http/http.module.js';

@Module({
  imports: [ConfigModule, DatabaseModule, HttpModule],
  controllers: [HealthController],
})
export class AppModule {}
