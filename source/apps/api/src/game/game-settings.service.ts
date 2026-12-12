import { Injectable } from '@nestjs/common';
import type { GameplaySettings, OtherSettings } from '@pss/shared';
import { DatabaseService } from '../database/database.service.js';
import {
  gameplaySettingsSchema,
  otherSettingsSchema,
} from './settings-schema.js';

/** One version of the gameplay settings. */
export interface SettingsSnapshot {
  /** The number players see; it is the id of the row, which the careers table points to. */
  version: number;
  settings: GameplaySettings;
}

/** Reads the settings the game plays on. Nothing here writes: the admin panel does. */
@Injectable()
export class GameSettingsService {
  constructor(private readonly database: DatabaseService) {}

  /** The newest version of the gameplay settings: the one a career started now plays on. */
  async current(): Promise<SettingsSnapshot> {
    const row = await this.database.client.settingsVersion.findFirst({
      orderBy: { id: 'desc' },
      select: { id: true, settings: true },
    });
    if (row === null) {
      // The seed is part of the migrations, so a database without settings is not migrated.
      throw new Error('there is no version of the gameplay settings');
    }
    return {
      version: row.id,
      settings: gameplaySettingsSchema.parse(row.settings),
    };
  }

  /** The settings that are not versioned (nickname limits, the support link...). */
  async other(): Promise<OtherSettings> {
    const rows = await this.database.client.otherSetting.findMany({
      select: { key: true, value: true },
    });
    const byKey = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    return otherSettingsSchema.parse(byKey);
  }
}
