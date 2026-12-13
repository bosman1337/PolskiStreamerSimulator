import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  EQUIPMENT_ITEMS,
  type AdminCareerTimelineItem,
  type AdminRankingEntry,
  type AdminRankingEntryDetail,
  type AdminRankingPage,
  type MaskedWord,
} from '@pss/shared';
import { notFound } from '../admin-content/content-http.js';
import type { AuthenticatedAdmin } from '../admin/admin-sessions.service.js';
import { Clock } from '../admin/clock.js';
import { DatabaseService } from '../database/database.service.js';
import { ApiException } from '../errors/api-error.js';
import { Prisma } from '../generated/prisma/client.js';
import type { RankingEntry as RankingRow } from '../generated/prisma/client.js';
import { holdsMaskedWord, ContentError } from '../rules/index.js';
import { CareerAccess } from '../game/career-access.js';
import { careerStateOf } from '../game/career-state.js';
import { CareerViewer } from '../game/career-viewer.js';
import { ContentService } from '../game/content.service.js';
import {
  GameSettingsService,
  type SettingsSnapshot,
} from '../game/game-settings.service.js';
import { RankingService, type RankingReader } from '../game/ranking.service.js';
import { readStoredOutcome } from '../game/step-record.js';
import { renderOutcome } from '../game/step-view.js';
import type { RankingListQuery } from './admin-ranking.schemas.js';

/**
 * Ranking moderation (ADM-9, docs/23-admin-ranking.md). Reads the table of a settings version
 * with the moderator's filters, one entry with its career and what the player did, and removes
 * and restores entries. A removal and a restore are one statement on one row each: no lock, and
 * no place is stored, so nothing is counted again (places are worked out when they are read).
 */
@Injectable()
export class AdminRankingService {
  private readonly logger = new Logger(AdminRankingService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly clock: Clock,
    private readonly settings: GameSettingsService,
    private readonly content: ContentService,
    private readonly ranking: RankingService,
    private readonly access: CareerAccess,
    private readonly viewer: CareerViewer,
  ) {}

  /** One page of the entries of one settings version, with the versions that have a table. */
  async list(query: RankingListQuery): Promise<AdminRankingPage> {
    const current = await this.settings.current();
    const version = query.settingsVersion ?? current.version;
    const snapshot = await this.snapshotOf(version, current);

    const filters = Prisma.sql`
      WHERE "settings_version_id" = ${version}::int
      ${stateFilter(query.state)}
      ${query.nick === '' ? Prisma.empty : Prisma.sql`AND strpos(lower("nick"), lower(${query.nick})) > 0`}`;
    const [{ total, rows, places }, versions, maskedWords] = await Promise.all([
      this.pageOf(query, filters),
      this.versions(current.version),
      this.content.maskedWords(),
    ]);

    return {
      settingsVersion: version,
      current: version === current.version,
      versions,
      items: rows.map((row) =>
        this.entryOf(row, snapshot, maskedWords, places.get(row.id) ?? null),
      ),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** The entry, the career as its player sees it now (no masking) and what the player did. */
  async detail(id: string): Promise<AdminRankingEntryDetail> {
    const row = await this.rowOf(id);
    const [snapshot, maskedWords, loaded] = await Promise.all([
      this.settings.version(row.settingsVersionId),
      this.content.maskedWords(),
      this.access.findById(row.careerId),
    ]);
    if (loaded === null) {
      // The foreign key is RESTRICT: a career with an entry is never deleted.
      throw new Error(`the career of the ranking entry ${id} is missing`);
    }
    const [entry, career, timeline] = await Promise.all([
      this.placeOf(row).then((place) =>
        this.entryOf(row, snapshot, maskedWords, place),
      ),
      this.viewer.render(loaded, false),
      this.timelineOf(loaded, snapshot),
    ]);
    return { entry, career, timeline };
  }

  /**
   * Removes the entry from the ranking: `removed_at` and `removed_by_login` in one conditional
   * statement. On a removed entry nothing changes (the first removal keeps its time and login).
   */
  async remove(id: string, admin: AuthenticatedAdmin): Promise<void> {
    const { count } = await this.database.client.rankingEntry.updateMany({
      where: { id, removedAt: null },
      data: { removedAt: this.clock.now(), removedByLogin: admin.login },
    });
    if (count === 0) {
      // Removed already, or no such entry.
      await this.rowOf(id);
      return;
    }
    this.logger.log(`Ranking entry ${id} removed by admin ${admin.id}`);
  }

  /** Brings the entry back: both columns cleared. On an entry that is shown it changes nothing. */
  async restore(
    id: string,
    admin: AuthenticatedAdmin,
  ): Promise<AdminRankingEntry> {
    const { count } = await this.database.client.rankingEntry.updateMany({
      where: { id, removedAt: { not: null } },
      data: { removedAt: null, removedByLogin: null },
    });
    if (count > 0) {
      this.logger.log(`Ranking entry ${id} restored by admin ${admin.id}`);
    }
    const row = await this.rowOf(id);
    const [snapshot, maskedWords] = await Promise.all([
      this.settings.version(row.settingsVersionId),
      this.content.maskedWords(),
    ]);
    return this.entryOf(row, snapshot, maskedWords, await this.placeOf(row));
  }

  private async rowOf(id: string): Promise<RankingRow> {
    const row = await this.database.client.rankingEntry.findUnique({
      where: { id },
    });
    if (row === null) throw notFound();
    return row;
  }

  /** The rows of these ids, in the order of the ids. */
  /**
   * The size of the filtered table and its page, read from one snapshot. The ids of the page and
   * the rows are two statements, so a removal or a restore between them would give a row that the
   * filter would not have chosen (a removed entry in `shown`, `total` counting another table
   * than the rows show), and the places counted afterwards would be those of the table after it
   * (two entries on place 1). A repeatable-read transaction sees the table as it was at its first
   * statement: the page, with its places, is the table before the change or after it, never a mix.
   */
  private pageOf(
    query: RankingListQuery,
    filters: Prisma.Sql,
  ): Promise<{
    total: number;
    rows: RankingRow[];
    places: Map<string, number | null>;
  }> {
    return this.database.client.$transaction(
      async (tx) => {
        const counted = await tx.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int AS n FROM "ranking_entries" ${filters}`;
        const total = counted[0]?.n ?? 0;

        // A page past the last one is empty; the offset is read only when it is inside the
        // table, so it stays within the integers of the database.
        const offset = (query.page - 1) * query.pageSize;
        const ids =
          offset >= total
            ? []
            : (
                await tx.$queryRaw<{ id: string }[]>`
                  SELECT "id" FROM "ranking_entries" ${filters}
                  ${orderBy(query.sort)}
                  LIMIT ${query.pageSize}::int OFFSET ${offset}::int`
              ).map((row) => row.id);
        const rows = await this.rowsInOrder(tx, ids);
        // The places are worked out in the same snapshot, so they are of the table the rows are of.
        const places = new Map<string, number | null>();
        for (const row of rows) places.set(row.id, await this.placeOf(row, tx));
        return { total, rows, places };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        // Up to one page of places (a count each) is read inside it.
        timeout: 15_000,
      },
    );
  }

  private async rowsInOrder(
    tx: Prisma.TransactionClient,
    ids: readonly string[],
  ): Promise<RankingRow[]> {
    if (ids.length === 0) return [];
    const rows = await tx.rankingEntry.findMany({
      where: { id: { in: [...ids] } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  /** The settings of a version the moderator asks for; one that does not exist is a 404. */
  private async snapshotOf(
    version: number,
    current: SettingsSnapshot,
  ): Promise<SettingsSnapshot> {
    if (version === current.version) return current;
    const exists = await this.database.client.settingsVersion.findUnique({
      where: { id: version },
      select: { id: true },
    });
    if (exists === null) throw notFound();
    return this.settings.version(version);
  }

  /** The current version and every version with an entry, removed or not, newest first. */
  private async versions(current: number): Promise<number[]> {
    const used = await this.database.client.rankingEntry.findMany({
      distinct: ['settingsVersionId'],
      select: { settingsVersionId: true },
    });
    const all = new Set([current, ...used.map((row) => row.settingsVersionId)]);
    return [...all].sort((a, b) => b - a);
  }

  /**
   * The place of an entry in the public table, null for a removed entry. `reader` is the
   * transaction a page was read in, so its places are of the table its rows are of.
   */
  private async placeOf(
    row: RankingRow,
    reader?: RankingReader,
  ): Promise<number | null> {
    if (row.removedAt !== null) return null;
    return this.ranking.position(
      {
        id: row.id,
        score: row.score,
        createdAt: row.createdAt,
        settingsVersionId: row.settingsVersionId,
      },
      reader,
    );
  }

  /**
   * An entry as the moderator sees it: the score is rebuilt from the row (nothing is calculated
   * again), the place is given (see `placeOf`), and the nick is as it was stored.
   */
  private entryOf(
    row: RankingRow,
    snapshot: SettingsSnapshot,
    maskedWords: readonly MaskedWord[],
    place: number | null,
  ): AdminRankingEntry {
    const { scoreWeights, startingPoints } = snapshot.settings;
    const point = startingPoints.find(
      (candidate) => candidate.id === row.startingPoint,
    );
    const equipment = {
      microphone: row.finalMicrophone,
      camera: row.finalCamera,
      computer: row.finalComputer,
      monitor: row.finalMonitor,
    };
    const equipmentLevelsAbove1 = EQUIPMENT_ITEMS.reduce(
      (sum, item) => sum + equipment[item] - 1,
      0,
    );
    return {
      id: row.id,
      careerId: row.careerId,
      nick: row.nick,
      settingsVersion: row.settingsVersionId,
      startingPointId: row.startingPoint,
      score: {
        subscriptions: {
          value: row.finalSubscriptions,
          weight: scoreWeights.subscription,
          points: row.pointsSubscriptions,
        },
        money: {
          value: row.finalMoney,
          weight: scoreWeights.money,
          points: row.pointsMoney,
        },
        equipment: {
          value: equipmentLevelsAbove1,
          weight: scoreWeights.equipmentLevel,
          points: row.pointsEquipment,
        },
        weeks: {
          value: row.weeksSurvived,
          weight: scoreWeights.week,
          points: row.pointsWeeks,
        },
        sum:
          row.pointsSubscriptions +
          row.pointsMoney +
          row.pointsEquipment +
          row.pointsWeeks,
        multiplierPercent: row.multiplierPercent,
        total: row.score,
      },
      finalStats: {
        money: row.finalMoney,
        subscriptions: row.finalSubscriptions,
        odklejka: row.finalOdklejka,
        equipment,
      },
      endReason: row.endReason,
      weeksSurvived: row.weeksSurvived,
      createdAt: row.createdAt.toISOString(),
      removal:
        row.removedAt === null
          ? null
          : { at: row.removedAt.toISOString(), by: row.removedByLogin ?? '' },
      place,
      startingPoint: {
        id: row.startingPoint,
        name: point?.name ?? row.startingPoint,
      },
      nickMasked: holdsMaskedWord(row.nick, maskedWords),
    };
  }

  /**
   * What the player did, in the order it happened: the log of the choices and the journal of the
   * sponsor answers and purchases, by `created_at`, a choice before an event in the same
   * millisecond. The outcome of a choice is the stored step of the log, read through its schema
   * and made into a view by the game's own code, with no masked words.
   */
  private async timelineOf(
    loaded: NonNullable<Awaited<ReturnType<CareerAccess['findById']>>>,
    snapshot: SettingsSnapshot,
  ): Promise<AdminCareerTimelineItem[]> {
    const { row, held } = loaded;
    const [log, events] = await Promise.all([
      this.database.client.careerLog.findMany({
        where: { careerId: row.id },
        include: { situation: { select: { id: true, internalTitle: true } } },
      }),
      this.database.client.careerEvent.findMany({
        where: { careerId: row.id },
      }),
    ]);
    const input = {
      career: {
        revision: row.revision,
        nickname: row.nickname,
        gender: row.gender,
        startingPointId: row.startingPoint,
        settingsVersion: row.settingsVersionId,
        state: careerStateOf(
          row,
          held.map((status) => status.statusId),
        ),
      },
      settings: snapshot.settings,
      statuses: new Map(),
      statusCasts: new Map(),
      ranking: null,
      maskedWords: null,
    };
    const items: { item: AdminCareerTimelineItem; order: number[] }[] = [];
    try {
      for (const entry of log) {
        const stored = readStoredOutcome(entry.outcome);
        items.push({
          item: {
            kind: 'choice',
            stepNumber: entry.stepNumber,
            week: entry.week,
            situation: {
              id: entry.situation.id,
              title: entry.situation.internalTitle,
            },
            outcome: renderOutcome(stored, { ...input, step: stored }),
            createdAt: entry.createdAt.toISOString(),
          },
          order: [entry.createdAt.getTime(), 0, entry.stepNumber],
        });
      }
    } catch (error) {
      // A text of an outcome the player saw cannot be filled again: a content bug the admin fixes
      // without a release, as for the career itself.
      if (!(error instanceof ContentError)) throw error;
      this.logger.warn(`a career log cannot be shown: ${error.message}`);
      throw new ApiException(
        HttpStatus.SERVICE_UNAVAILABLE,
        'service_unavailable',
        'The career cannot be shown now.',
      );
    }
    for (const event of events) {
      const createdAt = event.createdAt.toISOString();
      if (event.kind === 'purchase') {
        if (
          event.item === null ||
          event.level === null ||
          event.cost === null
        ) {
          throw new Error(
            `the purchase ${event.id} of the journal is incomplete`,
          );
        }
        items.push({
          item: {
            kind: 'purchase',
            week: event.week,
            item: event.item,
            level: event.level,
            cost: event.cost,
            createdAt,
          },
          order: [event.createdAt.getTime(), 1, event.revision],
        });
      } else {
        if (event.sponsorId === null || event.sponsorName === null) {
          throw new Error(
            `the sponsor answer ${event.id} of the journal is incomplete`,
          );
        }
        items.push({
          item: {
            kind: 'sponsorAnswer',
            week: event.week,
            accepted: event.kind === 'sponsorAccepted',
            sponsor: { id: event.sponsorId, name: event.sponsorName },
            createdAt,
          },
          order: [event.createdAt.getTime(), 1, event.revision],
        });
      }
    }
    return items
      .sort(
        (a, b) =>
          a.order[0]! - b.order[0]! ||
          a.order[1]! - b.order[1]! ||
          a.order[2]! - b.order[2]!,
      )
      .map(({ item }) => item);
  }
}

/** The filter of `state`. */
function stateFilter(state: RankingListQuery['state']): Prisma.Sql {
  if (state === 'shown') return Prisma.sql`AND "removed_at" IS NULL`;
  if (state === 'removed') return Prisma.sql`AND "removed_at" IS NOT NULL`;
  return Prisma.empty;
}

/** The order of the table, or the latest first; the id makes either total. */
function orderBy(sort: RankingListQuery['sort']): Prisma.Sql {
  return sort === 'place'
    ? Prisma.sql`ORDER BY "score" DESC, "created_at" ASC, "id" ASC`
    : Prisma.sql`ORDER BY "created_at" DESC, "id" DESC`;
}
