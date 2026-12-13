import { Controller, Get, Header, Headers, Query, Req } from '@nestjs/common';
import type { RankingTable } from '@pss/shared';
import type { Request } from 'express';
import { rankingQueryPipe } from './ranking-requests.schema.js';
import { RankingService } from './ranking.service.js';
import { streamerModeRequested } from './streamer-mode.js';

/**
 * `GET /api/ranking`: the ranking table of one settings version (docs/17-ranking.md). Public. The
 * answer depends on the career token (the player's own entry) and on streamer mode, so it is
 * never cached or shared.
 */
@Controller('ranking')
export class RankingController {
  constructor(private readonly ranking: RankingService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async table(
    @Query(rankingQueryPipe) query: { settingsVersion?: number },
    @Headers('authorization') authorization: string | undefined,
    @Req() request: Request,
  ): Promise<RankingTable> {
    return this.ranking.table(
      query.settingsVersion,
      authorization,
      streamerModeRequested(request),
    );
  }
}
