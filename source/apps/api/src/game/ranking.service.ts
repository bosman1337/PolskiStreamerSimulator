import { HttpStatus, Injectable } from '@nestjs/common';
import type { RankingRow, RankingSubmitted, RankingTable } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { ApiException } from '../errors/api-error.js';
import { maskNickname, maskText } from '../rules/index.js';
import { hashCareerToken } from './career-token.js';
import { readCareerToken } from './career-token-auth.js';
import { ContentService } from './content.service.js';
import { GameSettingsService } from './game-settings.service.js';

/** What decides a place: a higher score, then the earlier entry, then the smaller id. */
interface Placed {
  id: string;
  score: number;
  createdAt: Date;
  settingsVersionId: number;
}

/** What reads the table: the client, or a transaction that reads it as of one moment. */
export type RankingReader = Pick<Prisma.TransactionClient, 'rankingEntry'>;

/** The ranking entry of a career as the summary shows it. */
export type OwnEntry = Omit<RankingSubmitted, 'submitted'>;

/**
 * Reads the ranking (docs/18-ranking.md): the place of one entry and the table of one settings
 * version. A table is the entries of one version that no admin removed, best score first, the
 * earlier entry ahead on a tie. The id only makes the order total, so two readers never disagree.
 * Nothing here writes.
 */
@Injectable()
export class RankingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
  ) {}

  /**
   * The place of an entry in its own table: 1 and the number of entries in front of it that are
   * not removed. It is worked out when asked, so it moves as others submit and admins remove. It
   * may be past the size of the table: every entry is kept. A caller that shows several places
   * at once passes the transaction it read the entries in, so the places are of one table.
   */
  async position(
    entry: Placed,
    reader: RankingReader = this.database.client,
  ): Promise<number> {
    const { score, createdAt, id } = entry;
    const ahead = await reader.rankingEntry.count({
      where: {
        settingsVersionId: entry.settingsVersionId,
        removedAt: null,
        OR: [
          { score: { gt: score } },
          { score, createdAt: { lt: createdAt } },
          { score, createdAt, id: { lt: id } },
        ],
      },
    });
    return ahead + 1;
  }

  /**
   * The entry of a career, or null when it was not submitted. The nick is as it was stored. A
   * removed entry is returned too, marked `removed`, with the place it would have among the
   * entries that are not removed (docs/23-admin-ranking.md).
   */
  async entryOf(careerId: string): Promise<OwnEntry | null> {
    const entry = await this.database.client.rankingEntry.findUnique({
      where: { careerId },
      select: {
        id: true,
        nick: true,
        score: true,
        createdAt: true,
        settingsVersionId: true,
        removedAt: true,
      },
    });
    if (entry === null) return null;
    return {
      entryId: entry.id,
      nick: entry.nick,
      position: await this.position(entry),
      removed: entry.removedAt !== null,
    };
  }

  /**
   * `GET /api/ranking`: the table of one version, the newest when none is asked for. The token of
   * a career is optional and a bad one is ignored: this is a public page, and a stale token in a
   * browser must not break it.
   */
  async table(
    requested: number | undefined,
    authorization: string | undefined,
    streamerMode: boolean,
  ): Promise<RankingTable> {
    const [current, other] = await Promise.all([
      this.settings.current(),
      this.settings.other(),
    ]);
    const version = requested ?? current.version;
    const versions = await this.versions(current.version);
    if (!versions.includes(version)) {
      throw new ApiException(
        HttpStatus.NOT_FOUND,
        'not_found',
        'There is no ranking table of this settings version.',
      );
    }
    const snapshot =
      version === current.version
        ? current
        : await this.settings.version(version);
    const [entries, ownEntryId, maskedWords] = await Promise.all([
      this.database.client.rankingEntry.findMany({
        where: { settingsVersionId: version, removedAt: null },
        orderBy: [{ score: 'desc' }, { createdAt: 'asc' }, { id: 'asc' }],
        take: other.rankingSize,
        select: { id: true, nick: true, score: true, startingPoint: true },
      }),
      this.ownEntryId(authorization, version),
      streamerMode ? this.content.maskedWords() : Promise.resolve(null),
    ]);
    const rows: RankingRow[] = entries.map((entry, index) => {
      const point = snapshot.settings.startingPoints.find(
        (candidate) => candidate.id === entry.startingPoint,
      );
      const name = point?.name ?? entry.startingPoint;
      return {
        entryId: entry.id,
        position: index + 1,
        nick:
          maskedWords === null
            ? entry.nick
            : maskNickname(entry.nick, maskedWords),
        score: entry.score,
        startingPoint: {
          id: entry.startingPoint,
          name: maskedWords === null ? name : maskText(name, maskedWords),
        },
      };
    });
    return {
      settingsVersion: version,
      current: version === current.version,
      rows,
      ownEntryId,
      versions,
    };
  }

  /** The versions that have a table, newest first: the current one and those with a live entry. */
  private async versions(current: number): Promise<number[]> {
    const used = await this.database.client.rankingEntry.findMany({
      where: { removedAt: null },
      distinct: ['settingsVersionId'],
      select: { settingsVersionId: true },
    });
    const all = new Set([current, ...used.map((row) => row.settingsVersionId)]);
    return [...all].sort((a, b) => b - a);
  }

  /** The entry of the token's career, when it is in this table and not removed. */
  private async ownEntryId(
    authorization: string | undefined,
    version: number,
  ): Promise<string | null> {
    const token = readCareerToken(authorization);
    if (token === null) return null;
    const entry = await this.database.client.rankingEntry.findFirst({
      where: {
        career: { tokenHash: hashCareerToken(token) },
        settingsVersionId: version,
        removedAt: null,
      },
      select: { id: true },
    });
    return entry?.id ?? null;
  }
}
