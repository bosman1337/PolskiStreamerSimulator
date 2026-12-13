import type { OtherSettings, ThresholdPreset } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { ValidationException } from '../errors/api-error.js';
import {
  otherSettingsInput,
  otherSettingsPipe,
} from './other-settings.schemas.js';

const EASY: ThresholdPreset = { id: 'easy', name: 'Łatwy', threshold: 8 };
const MEDIUM: ThresholdPreset = { id: 'medium', name: 'Średni', threshold: 12 };

/** The other settings the seed writes (migration `seed_settings`). */
const DEFAULTS: OtherSettings = {
  supportLink: null,
  thresholdPresets: [
    EASY,
    MEDIUM,
    { id: 'hard', name: 'Trudny', threshold: 16 },
    { id: 'very_hard', name: 'Bardzo trudny', threshold: 19 },
  ],
  rankingSize: 100,
  nicknameMinLength: 3,
  nicknameMaxLength: 20,
  abandonedCareerDays: 30,
};

/** The paths of the problems, as the 400 lists them; none when the settings pass. */
function problemsOf(settings: unknown): string[] {
  const result = otherSettingsInput.safeParse(settings);
  if (result.success) return [];
  return result.error.issues.map((issue) => issue.path.join('.'));
}

const withPresets = (thresholdPresets: unknown[]) => ({
  ...DEFAULTS,
  thresholdPresets,
});

describe('the other settings', () => {
  it('lets the defaults pass', () => {
    expect(problemsOf(DEFAULTS)).toEqual([]);
    expect(otherSettingsPipe.transform(DEFAULTS)).toEqual(DEFAULTS);
  });

  it.each([
    ['rankingSize', 0],
    ['rankingSize', 1001],
    ['nicknameMinLength', 0],
    ['nicknameMaxLength', 2],
    ['nicknameMaxLength', 41],
    ['abandonedCareerDays', 0],
    ['abandonedCareerDays', 3651],
    ['abandonedCareerDays', 30.5],
  ])('refuses %s at %s', (field, value) => {
    expect(problemsOf({ ...DEFAULTS, [field]: value })).toContain(field);
  });

  it('takes the widest nickname limits and one length for all', () => {
    const widest = { nicknameMinLength: 1, nicknameMaxLength: 40 };
    const one = { nicknameMinLength: 3, nicknameMaxLength: 3 };

    expect(problemsOf({ ...DEFAULTS, ...widest })).toEqual([]);
    expect(problemsOf({ ...DEFAULTS, ...one })).toEqual([]);
  });

  it('refuses a shortest nickname above the longest', () => {
    const limits = { nicknameMinLength: 12, nicknameMaxLength: 11 };

    expect(problemsOf({ ...DEFAULTS, ...limits })).toEqual([
      'nicknameMinLength',
    ]);
  });

  it('refuses a field that is missing, of another type or unknown', () => {
    const missing: Record<string, unknown> = { ...DEFAULTS };
    delete missing.rankingSize;
    for (const settings of [
      missing,
      { ...DEFAULTS, rankingSize: '100' },
      { ...DEFAULTS, theme: 'dark' },
      withPresets([{ ...EASY, color: 'red' }]),
    ]) {
      expect(() => otherSettingsPipe.transform(settings)).toThrow(
        ValidationException,
      );
    }
  });
});

describe('the support link', () => {
  it('takes null or an https address, trimmed', () => {
    const link = 'https://buymeacoffee.com/streamer';

    const parsed = otherSettingsInput.parse({
      ...DEFAULTS,
      supportLink: `  ${link} `,
    });

    expect(parsed.supportLink).toBe(link);
    expect(problemsOf({ ...DEFAULTS, supportLink: null })).toEqual([]);
  });

  it.each([
    'http://buymeacoffee.com/streamer',
    'javascript:alert(1)',
    'data:text/html,hi',
    'buymeacoffee.com/streamer',
    'https://',
    '',
    `https://example.com/${'a'.repeat(481)}`,
    'https://example.com/a\tb',
  ])('refuses "%s"', (supportLink) => {
    expect(problemsOf({ ...DEFAULTS, supportLink })).toContain('supportLink');
  });

  it('never repeats the address in a message', () => {
    const supportLink = 'javascript:alert(1)';

    const result = otherSettingsInput.safeParse({ ...DEFAULTS, supportLink });

    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).not.toContain('alert');
  });
});

describe('the threshold presets', () => {
  it('takes none of them, or up to 10', () => {
    const ten = Array.from({ length: 10 }, (_, index) => ({
      id: `preset_${index}`,
      name: `Próg ${index}`,
      threshold: index + 1,
    }));
    const eleven = [...ten, { id: 'x', name: 'X', threshold: 1 }];

    expect(problemsOf(withPresets([]))).toEqual([]);
    expect(problemsOf(withPresets(ten))).toEqual([]);
    expect(problemsOf(withPresets(eleven))).toEqual(['thresholdPresets']);
  });

  it('refuses an id or a name another preset has', () => {
    const sameId = { ...MEDIUM, id: 'easy' };
    const sameName = { ...MEDIUM, name: 'ŁATWY' };

    expect(problemsOf(withPresets([EASY, sameId]))).toEqual([
      'thresholdPresets.1.id',
    ]);
    expect(problemsOf(withPresets([EASY, sameName]))).toEqual([
      'thresholdPresets.1.name',
    ]);
  });

  it.each([
    ['id', 'Easy'],
    ['id', 'a'.repeat(31)],
    ['name', ' '],
    ['name', 'a'.repeat(61)],
    ['threshold', 0],
    ['threshold', 31],
  ])('refuses the %s %s', (field, value) => {
    const preset = { ...EASY, [field]: value };

    expect(problemsOf(withPresets([preset]))).toEqual([
      `thresholdPresets.0.${field}`,
    ]);
  });
});
