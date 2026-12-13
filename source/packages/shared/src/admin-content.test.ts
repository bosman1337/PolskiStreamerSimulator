import { describe, expect, expectTypeOf, it } from 'vitest';
import { ADMIN_CONTENT_LIMITS, ADMIN_CONTENT_PATHS } from './index.js';
import type {
  AdminChatMessage,
  AdminChatMessageInput,
  AdminContentList,
  AdminMaskedWord,
  AdminMaskedWordInput,
  AdminNicknamePhrase,
  AdminNicknamePhraseInput,
  AdminSponsor,
  AdminSponsorInput,
  AdminStatus,
  AdminStatusInput,
  ChatMessage,
  NicknamePhrase,
  Sponsor,
  Status,
  StatusEffect,
} from './index.js';

describe('admin content contract', () => {
  it('has one collection per kind of content, all behind the admin routes', () => {
    expect(Object.keys(ADMIN_CONTENT_PATHS).sort()).toEqual([
      'chatMessages',
      'maskedWords',
      'nicknamePhrases',
      'sponsors',
      'statuses',
    ]);
    for (const path of Object.values(ADMIN_CONTENT_PATHS)) {
      expect(path).toMatch(/^\/api\/admin\/[a-z-]+$/);
      // The auth calls own /api/admin/auth.
      expect(path).not.toBe('/api/admin/auth');
    }
    expect(new Set(Object.values(ADMIN_CONTENT_PATHS)).size).toBe(5);
  });

  it('keeps every limit a positive whole number', () => {
    for (const [name, value] of Object.entries(ADMIN_CONTENT_LIMITS)) {
      expect(Number.isInteger(value), name).toBe(true);
      expect(value, name).toBeGreaterThan(0);
    }
  });

  it('shows the content the way the game reads it, plus what the panel needs', () => {
    expectTypeOf<AdminStatus>().toMatchTypeOf<Status>();
    expectTypeOf<AdminSponsor>().toMatchTypeOf<Sponsor>();
    expectTypeOf<AdminNicknamePhrase>().toMatchTypeOf<NicknamePhrase>();
    expectTypeOf<AdminChatMessage>().toMatchTypeOf<ChatMessage>();
    for (const item of [
      {} as AdminStatus,
      {} as AdminSponsor,
      {} as AdminNicknamePhrase,
      {} as AdminChatMessage,
      {} as AdminMaskedWord,
    ]) {
      expectTypeOf(item.updatedByLogin).toEqualTypeOf<string | null>();
    }
    expectTypeOf<AdminStatus['hidden']>().toEqualTypeOf<boolean>();
    expectTypeOf<AdminSponsor['hidden']>().toEqualTypeOf<boolean>();
    expectTypeOf<AdminNicknamePhrase['maskedWords']>().toEqualTypeOf<
      string[]
    >();
  });

  it('takes the same fields as it gives, without the ones the API owns', () => {
    expectTypeOf<AdminStatusInput['effects']>().toEqualTypeOf<StatusEffect[]>();
    expectTypeOf<AdminStatusInput>().not.toHaveProperty('id');
    expectTypeOf<AdminStatusInput>().not.toHaveProperty('hidden');
    expectTypeOf<AdminSponsorInput>().not.toHaveProperty('id');
    expectTypeOf<AdminNicknamePhraseInput>().not.toHaveProperty('maskedWords');
    expectTypeOf<AdminChatMessageInput>().not.toHaveProperty('id');
    expectTypeOf<AdminMaskedWordInput>().toEqualTypeOf<{
      word: string;
      stem: boolean;
    }>();
  });

  it('answers a list as its items', () => {
    expectTypeOf<AdminContentList<AdminStatus>>().toEqualTypeOf<{
      items: AdminStatus[];
    }>();
  });
});
