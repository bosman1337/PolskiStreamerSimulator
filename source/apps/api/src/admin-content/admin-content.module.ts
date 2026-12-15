import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { AdminModule } from '../admin/admin.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { GameModule } from '../game/game.module.js';
import { ChatMessagesController } from './chat-messages.controller.js';
import { ChatMessagesService } from './chat-messages.service.js';
import { noStore } from './content-http.js';
import { MaskedWordsController } from './masked-words.controller.js';
import { MaskedWordsService } from './masked-words.service.js';
import { NicknamePhrasesController } from './nickname-phrases.controller.js';
import { NicknamePhrasesService } from './nickname-phrases.service.js';
import { SituationEditorController } from './situation-editor.controller.js';
import { SituationsController } from './situations.controller.js';
import { SituationsService } from './situations.service.js';
import { SponsorsController } from './sponsors.controller.js';
import { SponsorsService } from './sponsors.service.js';
import { StatusesController } from './statuses.controller.js';
import { StatusesService } from './statuses.service.js';

/**
 * The content API of the admin panel (ADM-3, docs/16-admin-content.md) and the situations of SIT-1 (docs/21-admin-situations.md). Every route sits
 * behind the admin login of AdminModule.
 */
@Module({
  imports: [AdminModule, DatabaseModule, GameModule],
  controllers: [
    NicknamePhrasesController,
    ChatMessagesController,
    MaskedWordsController,
    StatusesController,
    SponsorsController,
    SituationsController,
    SituationEditorController,
  ],
  providers: [
    NicknamePhrasesService,
    ChatMessagesService,
    MaskedWordsService,
    StatusesService,
    SponsorsService,
    SituationsService,
  ],
})
export class AdminContentModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(noStore)
      .forRoutes(
        NicknamePhrasesController,
        ChatMessagesController,
        MaskedWordsController,
        StatusesController,
        SponsorsController,
        SituationsController,
        SituationEditorController,
      );
  }
}
