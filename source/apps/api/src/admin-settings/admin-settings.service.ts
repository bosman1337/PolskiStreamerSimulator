import { isDeepStrictEqual } from 'node:util';
import { Injectable } from '@nestjs/common';
import type {
  AdminOtherSettings,
  GameplaySettingsVersion,
  GameplaySettingsVersionList,
  OtherSettings,
  SaveGameplaySettingsRequest,
} from '@pss/shared';
import { conflict } from '../admin-content/content-http.js';
import { PHRASES_LOCK } from '../admin-content/nickname-phrases.service.js';
import type { AuthenticatedAdmin } from '../admin/index.js';
import { DatabaseService } from '../database/database.service.js';
import {
  gameplaySettingsSchema,
  otherSettingsSchema,
} from '../game/settings-schema.js';
import { Prisma } from '../generated/prisma/client.js';
import { nicknameLimitsProblem } from './nickname-limits.js';

// The settings API of the admin panel (docs/17-admin-settings.md). A version of the gameplay
// settings is never edited: a save inserts the next one. The game reads the newest
// (GameSettingsService), so a save applies to the next career that starts.

/** One lock for saving versions: a save reads the current version, then inserts the next. */
const VERSIONS_LOCK =
  'SELECT 1 FROM (SELECT pg_advisory_xact_lock(7304)) AS locked';

const VERSION_FIELDS = {
  id: true,
  settings: true,
  createdAt: true,
  createdByLogin: true,
} as const;

const OTHER_FIELDS = {
  key: true,
  value: true,
  updatedAt: true,
  updatedByLogin: true,
} as const;

interface OtherRow {
  key: string;
  value: Prisma.JsonValue;
  updatedAt: Date;
  updatedByLogin: string | null;
}

interface VersionRow {
  id: number;
  settings: Prisma.JsonValue;
  createdAt: Date;
  createdByLogin: string;
}

function versionOf(row: VersionRow): GameplaySettingsVersion {
  return {
    version: row.id,
    settings: gameplaySettingsSchema.parse(row.settings),
    createdAt: row.createdAt.toISOString(),
    createdBy: row.createdByLogin,
  };
}

type Reader = Pick<DatabaseService['client'], 'settingsVersion'>;

/** The newest version: the one a career started now plays on. */
async function newestVersion(reader: Reader): Promise<GameplaySettingsVersion> {
  const row = await reader.settingsVersion.findFirst({
    orderBy: { id: 'desc' },
    select: VERSION_FIELDS,
  });
  // The seed is a migration, so a database without settings is not migrated.
  if (row === null)
    throw new Error('there is no version of the gameplay settings');
  return versionOf(row);
}

function otherSettingsOf(rows: readonly OtherRow[]): OtherSettings {
  return otherSettingsSchema.parse(
    Object.fromEntries(rows.map((row) => [row.key, row.value])),
  );
}

function adminOtherSettingsOf(rows: readonly OtherRow[]): AdminOtherSettings {
  const settings = otherSettingsOf(rows);
  const latest = rows.reduce((a, b) => (b.updatedAt > a.updatedAt ? b : a));
  return {
    settings,
    updatedAt: latest.updatedAt.toISOString(),
    updatedBy: latest.updatedByLogin,
  };
}

/** A value for a JSON column: null is the JSON null, as the seed writes it. */
function jsonOf(value: unknown) {
  return value === null ? Prisma.JsonNull : (value as Prisma.InputJsonValue);
}

/** What a save did. */
export interface SavedVersion {
  /** False when the settings were the same as the current ones: nothing was saved. */
  created: boolean;
  version: GameplaySettingsVersion;
}

@Injectable()
export class AdminSettingsService {
  constructor(private readonly database: DatabaseService) {}

  current(): Promise<GameplaySettingsVersion> {
    return newestVersion(this.database.client);
  }

  async versions(): Promise<GameplaySettingsVersionList> {
    const rows = await this.database.client.settingsVersion.findMany({
      orderBy: { id: 'desc' },
      select: VERSION_FIELDS,
    });
    return { items: rows.map(versionOf) };
  }

  async save(
    request: SaveGameplaySettingsRequest,
    admin: AuthenticatedAdmin,
  ): Promise<SavedVersion> {
    return this.database.client.$transaction(async (tx) => {
      await tx.$queryRawUnsafe(VERSIONS_LOCK);
      const current = await newestVersion(tx);
      // No change, no version: a new one would also start an empty ranking table.
      if (isDeepStrictEqual(current.settings, request.settings)) {
        return { created: false, version: current };
      }
      if (request.basedOnVersion !== current.version) {
        throw conflict(
          'Another version of the gameplay settings was saved first.',
        );
      }
      const row = await tx.settingsVersion.create({
        data: {
          settings: request.settings as unknown as Prisma.InputJsonValue,
          createdByAdminId: admin.id,
          createdByLogin: admin.login,
        },
        select: VERSION_FIELDS,
      });
      return { created: true, version: versionOf(row) };
    });
  }

  async other(): Promise<AdminOtherSettings> {
    const rows = await this.database.client.otherSetting.findMany({
      select: OTHER_FIELDS,
    });
    return adminOtherSettingsOf(rows);
  }

  async saveOther(
    input: OtherSettings,
    admin: AuthenticatedAdmin,
  ): Promise<AdminOtherSettings> {
    return this.database.client.$transaction(async (tx) => {
      // The lock of the phrase writes, before the read: two saves run one after the other, so
      // the limits are checked as they end up, and a phrase saved at the same moment waits too.
      await tx.$queryRawUnsafe(PHRASES_LOCK);
      const stored = otherSettingsOf(
        await tx.otherSetting.findMany({ select: OTHER_FIELDS }),
      );
      if (
        input.nicknameMinLength !== stored.nicknameMinLength ||
        input.nicknameMaxLength !== stored.nicknameMaxLength
      ) {
        const phrases = await tx.nicknamePhrase.findMany({
          select: { text: true, kind: true },
        });
        const problem = nicknameLimitsProblem(input, phrases);
        if (problem !== null) throw conflict(problem);
      }
      // Only a value that changes gets the login and the time.
      for (const key of Object.keys(input) as (keyof OtherSettings)[]) {
        if (isDeepStrictEqual(input[key], stored[key])) continue;
        await tx.otherSetting.update({
          where: { key },
          data: { value: jsonOf(input[key]), updatedByLogin: admin.login },
        });
      }
      return adminOtherSettingsOf(
        await tx.otherSetting.findMany({ select: OTHER_FIELDS }),
      );
    });
  }
}
