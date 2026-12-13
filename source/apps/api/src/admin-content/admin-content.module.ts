import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { GameModule } from '../game/game.module.js';
import { ChatMessagesController } from './chat-messages.controller.js';
import { ChatMessagesService } from './chat-messages.service.js';
import { MaskedWordsController } from './masked-words.controller.js';
import { MaskedWordsService } from './masked-words.service.js';
import { NicknamePhrasesController } from './nickname-phrases.controller.js';
import { NicknamePhrasesService } from './nickname-phrases.service.js';

/**
 * The content API of the admin panel (ADM-3, docs/16-admin-content.md). Every route sits
 * behind the admin login of AdminModule.
 */
@Module({
  imports: [AdminModule, DatabaseModule, GameModule],
  controllers: [
    NicknamePhrasesController,
    ChatMessagesController,
    MaskedWordsController,
  ],
  providers: [NicknamePhrasesService, ChatMessagesService, MaskedWordsService],
})
export class AdminContentModule {}
