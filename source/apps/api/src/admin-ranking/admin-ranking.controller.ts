import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type {
  AdminRankingEntry,
  AdminRankingEntryDetail,
  AdminRankingPage,
} from '@pss/shared';
import { ContentIdPipe } from '../admin-content/content-http.js';
import {
  AdminRoute,
  type AuthenticatedAdmin,
  CurrentAdmin,
} from '../admin/index.js';
import {
  rankingListPipe,
  type RankingListQuery,
} from './admin-ranking.schemas.js';
import { AdminRankingService } from './admin-ranking.service.js';

/** `/api/admin/ranking/entries`, docs/23-admin-ranking.md. Both roles may moderate. */
@Controller('admin/ranking/entries')
@AdminRoute()
export class AdminRankingController {
  constructor(private readonly ranking: AdminRankingService) {}

  @Get()
  list(
    @Query(rankingListPipe) query: RankingListQuery,
  ): Promise<AdminRankingPage> {
    return this.ranking.list(query);
  }

  @Get(':id')
  detail(
    @Param('id', new ContentIdPipe()) id: string,
  ): Promise<AdminRankingEntryDetail> {
    return this.ranking.detail(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<void> {
    await this.ranking.remove(id, admin);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.OK)
  restore(
    @Param('id', new ContentIdPipe()) id: string,
    @CurrentAdmin() admin: AuthenticatedAdmin,
  ): Promise<AdminRankingEntry> {
    return this.ranking.restore(id, admin);
  }
}
