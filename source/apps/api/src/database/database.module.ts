import { Module } from '@nestjs/common';
import type { AppConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { DATABASE_URL } from './database-url.js';
import { DatabaseService } from './database.service.js';

@Module({
  providers: [
    {
      provide: DATABASE_URL,
      useFactory: (config: AppConfig) => config.databaseUrl,
      inject: [APP_CONFIG],
    },
    DatabaseService,
  ],
  exports: [DatabaseService],
})
export class DatabaseModule {}
