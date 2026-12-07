import { Module } from '@nestjs/common';
import { DATABASE_URL, readDatabaseUrl } from './database-url.js';
import { DatabaseService } from './database.service.js';

@Module({
  providers: [
    { provide: DATABASE_URL, useFactory: () => readDatabaseUrl() },
    DatabaseService,
  ],
  exports: [DatabaseService],
})
export class DatabaseModule {}
