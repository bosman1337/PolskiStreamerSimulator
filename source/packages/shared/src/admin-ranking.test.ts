import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ADMIN_CONTENT_PATHS,
  ADMIN_RANKING_LIMITS,
  ADMIN_RANKING_PATH,
  ADMIN_RANKING_SORTS,
  ADMIN_RANKING_STATES,
  ADMIN_SETTINGS_PATHS,
  ADMIN_SITUATIONS_PATH,
  GAME_API_PATHS,
} from './index.js';
import type {
  AdminCareerTimelineItem,
  AdminRankingEntry,
  AdminRankingEntryDetail,
  AdminRankingPage,
  AdminRankingQuery,
  CareerView,
  OutcomeStep,
  RankingEntry,
  StartingPointLabel,
} from './index.js';

describe('admin ranking contract', () => {
  it('has a collection of its own behind the admin routes, apart from the public table', () => {
    expect(ADMIN_RANKING_PATH).toBe('/api/admin/ranking/entries');
    const others: string[] = [
      ...Object.values(ADMIN_CONTENT_PATHS),
      ...Object.values(ADMIN_SETTINGS_PATHS),
      ...Object.values(GAME_API_PATHS),
      ADMIN_SITUATIONS_PATH,
    ];
    expect(others).not.toContain(ADMIN_RANKING_PATH);
  });

  it('filters by state and orders by place or by time, place first', () => {
    expect(ADMIN_RANKING_STATES).toEqual(['all', 'shown', 'removed']);
    expect(ADMIN_RANKING_SORTS).toEqual(['place', 'newest']);
  });

  it('keeps the page size between 1 and its maximum, the default inside', () => {
    const { defaultPageSize, maxPageSize, nickSearchMaxLength } =
      ADMIN_RANKING_LIMITS;
    for (const value of [defaultPageSize, maxPageSize, nickSearchMaxLength]) {
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThan(0);
    }
    expect(defaultPageSize).toBeLessThanOrEqual(maxPageSize);
  });

  it('shows an entry with its removal, its place and the name of its starting point', () => {
    expectTypeOf<AdminRankingEntry>().toMatchTypeOf<RankingEntry>();
    expectTypeOf<AdminRankingEntry['removal']>().toEqualTypeOf<{
      at: string;
      by: string;
    } | null>();
    expectTypeOf<AdminRankingEntry['place']>().toEqualTypeOf<number | null>();
    expectTypeOf<
      AdminRankingEntry['startingPoint']
    >().toEqualTypeOf<StartingPointLabel>();
    expectTypeOf<AdminRankingEntry['nickMasked']>().toEqualTypeOf<boolean>();
    expectTypeOf<AdminRankingPage['items']>().toEqualTypeOf<
      AdminRankingEntry[]
    >();
  });

  it('takes every query parameter as optional', () => {
    const none: AdminRankingQuery = {};
    expect(none).toEqual({});
  });

  it('opens an entry with the career as its player sees it and the decisions in order', () => {
    expectTypeOf<
      AdminRankingEntryDetail['career']
    >().toEqualTypeOf<CareerView>();
    expectTypeOf<AdminCareerTimelineItem['kind']>().toEqualTypeOf<
      'choice' | 'sponsorAnswer' | 'purchase'
    >();
    expectTypeOf<
      Extract<AdminCareerTimelineItem, { kind: 'choice' }>['outcome']
    >().toEqualTypeOf<OutcomeStep>();
  });
});
