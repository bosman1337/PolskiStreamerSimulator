import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  ADMIN_CONTENT_PATHS,
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SETTINGS_PATHS,
} from './index.js';
import type {
  AdminOtherSettings,
  GameplaySettings,
  GameplaySettingsVersion,
  GameplaySettingsVersionList,
  OtherSettings,
  SaveGameplaySettingsRequest,
} from './index.js';

type Save = SaveGameplaySettingsRequest;
type Version = GameplaySettingsVersion;
type Versions = GameplaySettingsVersionList;
type Other = AdminOtherSettings;

describe('admin settings contract', () => {
  it('has the gameplay settings, their versions and the other settings, behind the admin routes', () => {
    expect(ADMIN_SETTINGS_PATHS).toEqual({
      gameplay: '/api/admin/settings/gameplay',
      gameplayVersions: '/api/admin/settings/gameplay/versions',
      other: '/api/admin/settings/other',
    });
    const contentPaths: string[] = Object.values(ADMIN_CONTENT_PATHS);
    for (const path of Object.values(ADMIN_SETTINGS_PATHS)) {
      expect(path).toMatch(/^\/api\/admin\/settings\/[a-z/]+$/);
      expect(contentPaths).not.toContain(path);
    }
  });

  it('keeps every bound a positive whole number', () => {
    for (const [name, value] of Object.entries(ADMIN_SETTINGS_LIMITS)) {
      expect(Number.isInteger(value), name).toBe(true);
      expect(value, name).toBeGreaterThan(0);
    }
  });

  it('lets the defaults of docs/03 and docs/10 pass every bound', () => {
    const limits = ADMIN_SETTINGS_LIMITS;
    expect(limits.maxWeeks).toBeGreaterThanOrEqual(52);
    // Exactly 5: the levels of docs/04-events.md, which the database checks (CHECK 1 to 5).
    expect(limits.maxEquipmentLevel).toBe(5);
    expect(limits.maxRollModifier).toBeGreaterThanOrEqual(4);
    expect(limits.maxStartingPoints).toBeGreaterThanOrEqual(3);
    expect(limits.maxScoreMultiplierPercent).toBeGreaterThanOrEqual(200);
    expect(limits.maxThresholdPresets).toBeGreaterThanOrEqual(4);
    expect(limits.maxThreshold).toBeGreaterThanOrEqual(19);
    expect(limits.maxRankingSize).toBeGreaterThanOrEqual(100);
    expect(limits.maxNicknameLength).toBeGreaterThanOrEqual(20);
    expect(limits.maxAbandonedCareerDays).toBeGreaterThanOrEqual(30);
  });

  it('saves the whole settings, based on the version the form was filled from', () => {
    expectTypeOf<Save['settings']>().toEqualTypeOf<GameplaySettings>();
    expectTypeOf<Save['basedOnVersion']>().toEqualTypeOf<number>();
    expectTypeOf<Versions['items']>().toEqualTypeOf<Version[]>();
  });

  it('shows the other settings with their latest change', () => {
    expectTypeOf<Other['settings']>().toEqualTypeOf<OtherSettings>();
    expectTypeOf<Other['updatedBy']>().toEqualTypeOf<string | null>();
  });
});
