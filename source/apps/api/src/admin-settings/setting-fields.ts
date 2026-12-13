import { ADMIN_SETTINGS_LIMITS } from '@pss/shared';
import { z } from 'zod';
import { contentText } from '../admin-content/content-text.js';

// The fields both kinds of settings share (docs/17-admin-settings.md). The messages never repeat
// the value: the request may hold anything.

/** A whole number from `min` to `max`. */
export const whole = (min: number, max: number) =>
  z.number().int().min(min).max(max);

/** The id of a starting point or a threshold preset, such as `hard` or `very_hard`. */
export const settingId = z
  .string()
  .max(ADMIN_SETTINGS_LIMITS.idMaxLength)
  .regex(
    /^[a-z][a-z0-9_]*$/,
    'Use lower case letters, digits and _, starting with a letter.',
  );

/** The name of a starting point or a threshold preset: the text rules of the content names. */
export const settingName = contentText({
  min: 1,
  max: ADMIN_SETTINGS_LIMITS.nameMaxLength,
  placeholders: 'none',
});

/** The positions of the values that are in the list earlier already. */
export function repeatedAt(values: readonly string[]): number[] {
  const seen = new Set<string>();
  const repeated: number[] = [];
  values.forEach((value, index) => {
    if (seen.has(value)) repeated.push(index);
    seen.add(value);
  });
  return repeated;
}

/** A name compared as the content names are: whatever the case. */
export const foldedName = (name: string): string => name.toLowerCase();
