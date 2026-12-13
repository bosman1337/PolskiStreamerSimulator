import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  UseInterceptors,
} from '@nestjs/common';
import type {
  AdminChatMessage,
  AdminChatMessageInput,
  AdminContentList,
} from '@pss/shared';
import { AdminRoute } from '../admin/index.js';
import { chatMessagePipe } from './chat-messages.schemas.js';
import { ChatMessagesService } from './chat-messages.service.js';
import { ContentIdPipe, NoStoreInterceptor } from './content-http.js';

/** `/api/admin/chat-messages`, docs/16-admin-content.md. */
@Controller('admin/chat-messages')
@AdminRoute()
@UseInterceptors(NoStoreInterceptor)
export class ChatMessagesController {
  constructor(private readonly messages: ChatMessagesService) {}

  @Get()
  list(): Promise<AdminContentList<AdminChatMessage>> {
    return this.messages.list();
  }

  @Get(':id')
  get(@Param('id', new ContentIdPipe()) id: string): Promise<AdminChatMessage> {
    return this.messages.get(id);
  }

  @Post()
  create(
    @Body(chatMessagePipe) body: AdminChatMessageInput,
  ): Promise<AdminChatMessage> {
    return this.messages.create(body);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(chatMessagePipe) body: AdminChatMessageInput,
  ): Promise<AdminChatMessage> {
    return this.messages.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', new ContentIdPipe()) id: string): Promise<void> {
    return this.messages.remove(id);
  }
}
