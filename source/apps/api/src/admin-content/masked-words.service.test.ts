import type { AdminMaskedWordInput } from '@pss/shared';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import { MaskedWordsService } from './masked-words.service.js';

// A database failure that is neither a duplicate nor a missing row is rethrown as it is:
// only the P2002 (a taken word) and the P2025 (a vanished row) become an ApiException.

const create = vi.fn();
const remove = vi.fn();
const database = {
  client: { maskedWord: { create, delete: remove } },
} as unknown as DatabaseService;

const input: AdminMaskedWordInput = { word: 'kabanos', stem: false };

describe('MaskedWordsService', () => {
  it('rethrows a database failure that is not a duplicate or a missing row on create', async () => {
    create.mockRejectedValue(new Error('connection lost'));

    await expect(
      new MaskedWordsService(database).create(input, 'admin'),
    ).rejects.toThrow('connection lost');
  });

  it('rethrows a database failure that is not a missing row on remove', async () => {
    remove.mockRejectedValue(new Error('connection lost'));

    await expect(
      new MaskedWordsService(database).remove('an-id'),
    ).rejects.toThrow('connection lost');
  });
});
