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
  AdminContentList,
  AdminNicknamePhrase,
  AdminNicknamePhraseInput,
} from '@pss/shared';
import { AdminRoute } from '../admin/index.js';
import { ContentIdPipe, NoStoreInterceptor } from './content-http.js';
import { phrasePipe } from './nickname-phrases.schemas.js';
import { NicknamePhrasesService } from './nickname-phrases.service.js';

/** `/api/admin/nickname-phrases`, docs/16-admin-content.md. */
@Controller('admin/nickname-phrases')
@AdminRoute()
@UseInterceptors(NoStoreInterceptor)
export class NicknamePhrasesController {
  constructor(private readonly phrases: NicknamePhrasesService) {}

  @Get()
  list(): Promise<AdminContentList<AdminNicknamePhrase>> {
    return this.phrases.list();
  }

  @Get(':id')
  get(
    @Param('id', new ContentIdPipe()) id: string,
  ): Promise<AdminNicknamePhrase> {
    return this.phrases.get(id);
  }

  @Post()
  create(
    @Body(phrasePipe) body: AdminNicknamePhraseInput,
  ): Promise<AdminNicknamePhrase> {
    return this.phrases.create(body);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(phrasePipe) body: AdminNicknamePhraseInput,
  ): Promise<AdminNicknamePhrase> {
    return this.phrases.update(id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', new ContentIdPipe()) id: string): Promise<void> {
    return this.phrases.remove(id);
  }
}
