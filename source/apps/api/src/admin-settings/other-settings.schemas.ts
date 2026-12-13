import { ADMIN_SETTINGS_LIMITS, type OtherSettings } from '@pss/shared';
import { z } from 'zod';
import { contentText } from '../admin-content/content-text.js';
import { ZodValidationPipe } from '../validation/zod-validation.pipe.js';
import { SHORTEST_GENERATED_NICKNAME } from './nickname-limits.js';
import {
  foldedName,
  repeatedAt,
  settingId,
  settingName,
  whole,
} from './setting-fields.js';

// What the other settings are checked for (docs/17-admin-settings.md, "What is checked: the
// other settings"). The checks against the nickname phrases need the database, so the service
// runs them (nickname-limits.ts).

const LIMITS = ADMIN_SETTINGS_LIMITS;

/** Only an https address: the game shows the link to every player. */
function isHttpsAddress(text: string): boolean {
  try {
    const address = new URL(text);
    return address.protocol === 'https:' && address.hostname !== '';
  } catch {
    return false;
  }
}

const linkText = contentText({
  min: 1,
  max: LIMITS.supportLinkMaxLength,
  placeholders: 'none',
});

const supportLink = linkText
  .refine(isHttpsAddress, 'Use an https:// address.')
  .nullable();

const thresholdPreset = z
  .object({
    id: settingId,
    name: settingName,
    threshold: whole(1, LIMITS.maxThreshold),
  })
  .strict();

const fields = z
  .object({
    supportLink,
    thresholdPresets: z.array(thresholdPreset).max(LIMITS.maxThresholdPresets),
    rankingSize: whole(1, LIMITS.maxRankingSize),
    nicknameMinLength: whole(1, LIMITS.maxNicknameLength),
    nicknameMaxLength: whole(
      SHORTEST_GENERATED_NICKNAME,
      LIMITS.maxNicknameLength,
    ),
    abandonedCareerDays: whole(1, LIMITS.maxAbandonedCareerDays),
  })
  .strict();

/** The whole other settings, checked. */
export const otherSettingsInput = fields.superRefine((settings, context) => {
  const report = (path: (string | number)[], message: string): void => {
    context.addIssue({ code: 'custom', path, message });
  };
  const presets = settings.thresholdPresets;
  for (const index of repeatedAt(presets.map((preset) => preset.id))) {
    report(['thresholdPresets', index, 'id'], 'Another preset has it.');
  }
  for (const index of repeatedAt(presets.map((p) => foldedName(p.name)))) {
    report(['thresholdPresets', index, 'name'], 'Another preset has it.');
  }
  if (settings.nicknameMinLength > settings.nicknameMaxLength) {
    report(['nicknameMinLength'], 'It must be at most the longest nickname.');
  }
}) satisfies z.ZodType<OtherSettings>;

/** For `@Body(...)` of `PUT /api/admin/settings/other`. */
export const otherSettingsPipe = new ZodValidationPipe(otherSettingsInput);
