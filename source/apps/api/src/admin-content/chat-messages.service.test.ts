import type { AdminChatMessageInput } from '@pss/shared';
import { describe, expect, it, vi } from 'vitest';
import type { DatabaseService } from '../database/database.service.js';
import { ChatMessagesService } from './chat-messages.service.js';

// A database failure that is not a missing row is rethrown as it is: only the P2025 of a
// vanished row becomes a 404.

const update = vi.fn();
const remove = vi.fn();
const database = {
  client: { chatMessage: { update, delete: remove } },
} as unknown as DatabaseService;

const input: AdminChatMessageInput = {
  text: 'Witaj {{gracz}}',
  odklejka: { from: 0, to: 100 },
  moment: 'any',
};

describe('ChatMessagesService', () => {
  it('rethrows a database failure that is not a missing row on update', async () => {
    update.mockRejectedValue(new Error('connection lost'));

    await expect(
      new ChatMessagesService(database).update('an-id', input, 'admin'),
    ).rejects.toThrow('connection lost');
  });

  it('rethrows a database failure that is not a missing row on remove', async () => {
    remove.mockRejectedValue(new Error('connection lost'));

    await expect(
      new ChatMessagesService(database).remove('an-id'),
    ).rejects.toThrow('connection lost');
  });
});
