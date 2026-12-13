import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { noStore } from '../admin-content/content-http.js';
import { AdminModule } from '../admin/admin.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { GameModule } from '../game/game.module.js';
import { AdminRankingController } from './admin-ranking.controller.js';
import { AdminRankingService } from './admin-ranking.service.js';

/**
 * The ranking moderation API of the admin panel (ADM-9, docs/23-admin-ranking.md): the entries of
 * a settings version, one entry with its career and what the player did, the removal of an entry
 * and its restore, for both roles. It reads the career with the code of the game.
 */
@Module({
  imports: [AdminModule, DatabaseModule, GameModule],
  controllers: [AdminRankingController],
  providers: [AdminRankingService],
})
export class AdminRankingModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Before the guard, so its refusals (401, 403) are not cached either.
    consumer.apply(noStore).forRoutes(AdminRankingController);
  }
}
