import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ADMIN_CONTENT_PATHS,
  ADMIN_SITUATION_LIMITS,
  ADMIN_SITUATIONS_PATH,
} from './index.js';
import type {
  AdminChoiceInput,
  AdminContentList,
  AdminSituation,
  AdminSituationEnabledRequest,
  AdminSituationInput,
  AdminSituationSummary,
  Choice,
  ChoiceId,
  Situation,
} from './index.js';

describe('admin situations contract', () => {
  it('has a collection of its own behind the admin routes', () => {
    expect(ADMIN_SITUATIONS_PATH).toBe('/api/admin/situations');
    expect(Object.values(ADMIN_CONTENT_PATHS)).not.toContain(
      ADMIN_SITUATIONS_PATH,
    );
  });

  it('keeps every limit a positive whole number', () => {
    for (const [name, value] of Object.entries(ADMIN_SITUATION_LIMITS)) {
      expect(Number.isInteger(value), name).toBe(true);
      expect(value, name).toBeGreaterThan(0);
    }
    // docs/04-events.md: 2–3 choices per situation.
    expect(ADMIN_SITUATION_LIMITS.minChoices).toBe(2);
    expect(ADMIN_SITUATION_LIMITS.maxChoices).toBe(3);
    // Above the 16 kB of the rest of the API: a situation at every limit is about 30 kB.
    expect(ADMIN_SITUATION_LIMITS.maxBodyBytes).toBeGreaterThanOrEqual(
      2 * 30 * 1024,
    );
  });

  it('shows a situation the way the game reads it, plus its state and its author', () => {
    expectTypeOf<AdminSituation>().toMatchTypeOf<Situation>();
    expectTypeOf<AdminSituation['choices']>().toEqualTypeOf<Choice[]>();
    expectTypeOf<AdminSituation['hidden']>().toEqualTypeOf<boolean>();
    expectTypeOf<AdminSituation['updatedByLogin']>().toEqualTypeOf<
      string | null
    >();
  });

  it('lists situations without their texts and choices', () => {
    expectTypeOf<AdminSituationSummary>().not.toHaveProperty('choices');
    expectTypeOf<AdminSituationSummary>().not.toHaveProperty('text');
    expectTypeOf<AdminSituationSummary>().not.toHaveProperty('sourceNote');
    expectTypeOf<AdminSituationSummary['enabled']>().toEqualTypeOf<boolean>();
    expectTypeOf<AdminSituationSummary['hidden']>().toEqualTypeOf<boolean>();
    expectTypeOf<AdminSituationSummary['updatedByLogin']>().toEqualTypeOf<
      string | null
    >();
    expectTypeOf<AdminContentList<AdminSituationSummary>>().toEqualTypeOf<{
      items: AdminSituationSummary[];
    }>();
  });

  it('takes the whole situation, with choices that may name the one they keep', () => {
    expectTypeOf<AdminSituationInput>().not.toHaveProperty('id');
    expectTypeOf<AdminSituationInput>().not.toHaveProperty('hidden');
    expectTypeOf<AdminSituationInput>().not.toHaveProperty('updatedAt');
    expectTypeOf<AdminSituationInput>().not.toHaveProperty('updatedByLogin');
    expectTypeOf<AdminSituationInput['choices']>().toEqualTypeOf<
      AdminChoiceInput[]
    >();
    expectTypeOf<AdminChoiceInput['id']>().toEqualTypeOf<
      ChoiceId | undefined
    >();
    expectTypeOf<
      AdminSituationEnabledRequest['enabled']
    >().toEqualTypeOf<boolean>();
  });
});
