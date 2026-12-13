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
  AdminMaskedWord,
  AdminMaskedWordInput,
  AdminContentList,
} from '@pss/shared';
import {
  AdminRoute,
  CurrentAdmin,
  type AuthenticatedAdmin,
} from '../admin/index.js';
import { maskedWordPipe } from './masked-words.schemas.js';
import { MaskedWordsService } from './masked-words.service.js';
import { ContentIdPipe } from './content-http.js';

/** `/api/admin/masked-words`, docs/16-admin-content.md. */
@Controller('admin/masked-words')
@AdminRoute()
export class MaskedWordsController {
  constructor(private readonly words: MaskedWordsService) {}

  @Get()
  list(): Promise<AdminContentList<AdminMaskedWord>> {
    return this.words.list();
  }

  @Get(':id')
  get(@Param('id', new ContentIdPipe()) id: string): Promise<AdminMaskedWord> {
    return this.words.get(id);
  }

  @Post()
  create(
    @Body(maskedWordPipe) body: AdminMaskedWordInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminMaskedWord> {
    return this.words.create(body, admin.login);
  }

  @Put(':id')
  update(
    @Param('id', new ContentIdPipe()) id: string,
    @Body(maskedWordPipe) body: AdminMaskedWordInput,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminMaskedWord> {
    return this.words.update(id, body, admin.login);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', new ContentIdPipe()) id: string): Promise<void> {
    return this.words.remove(id);
  }
}
