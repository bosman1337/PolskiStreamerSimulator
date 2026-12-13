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
} from '@nestjs/common';
import type {
  AdminChatMessage,
  AdminChatMessageInput,
  AdminContentList,
} from '@pss/shared';
import {
  AdminRoute,
  CurrentAdmin,
  type AuthenticatedAdmin,
} from '../admin/index.js';
import { chatMessagePipe } from './chat-messages.schemas.js';
import { ChatMessagesService } from './chat-messages.service.js';
import { ContentIdPipe } from './content-http.js';

/** `/api/admin/chat-messages`, docs/16-admin-content.md. */
@Controller('admin/chat-messages')
@AdminRoute()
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
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminChatMessage> {
    return this.messages.create(body, admin.login);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(chatMessagePipe) body: AdminChatMessageInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminChatMessage> {
    return this.messages.update(id, body, admin.login);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', new ContentIdPipe()) id: string): Promise<void> {
    return this.messages.remove(id);
  }
}
