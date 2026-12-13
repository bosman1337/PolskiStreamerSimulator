import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import { GameSettingsService } from './game-settings.service.js';

// The reads that fail: a database without the seed has no settings version, and a career
// pointing at a version that is gone is a broken invariant (the table refuses such deletes).

const findFirst = vi.fn();
const findUnique = vi.fn();
const database = {
  client: { settingsVersion: { findFirst, findUnique } },
} as unknown as DatabaseService;

describe('GameSettingsService', () => {
  it('fails when the database holds no version of the gameplay settings', async () => {
    findFirst.mockResolvedValue(null);

    await expect(new GameSettingsService(database).current()).rejects.toThrow(
      'there is no version of the gameplay settings',
    );
  });

  it('fails when the requested version does not exist', async () => {
    findUnique.mockResolvedValue(null);

    await expect(new GameSettingsService(database).version(7)).rejects.toThrow(
      'there is no version 7 of the gameplay settings',
    );
  });
});
