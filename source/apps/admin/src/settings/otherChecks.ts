import {
  ADMIN_SETTINGS_LIMITS,
  type OtherSettings,
  type ThresholdPreset,
} from '@pss/shared';
import { oneLineProblem, textLength } from '../content/validation';
import { idProblem, nameProblem } from './gameplayChecks';
import { numberProblem, parseWhole } from './numbers';
import type { Problems } from './gameplayChecks';

const LIMITS = ADMIN_SETTINGS_LIMITS;

/** One threshold preset as typed. */
export interface PresetForm {
  /** Tells the rows apart for React while one is removed from the middle. */
  key: number;
  id: string;
  name: string;
  threshold: string;
}

export interface OtherForm {
  supportLink: string;
  presets: PresetForm[];
  rankingSize: string;
  nicknameMinLength: string;
  nicknameMaxLength: string;
  abandonedCareerDays: string;
  /** The key the next added preset gets. */
  nextKey: number;
}

export function toOtherForm(settings: OtherSettings): OtherForm {
  return {
    supportLink: settings.supportLink ?? '',
    presets: settings.thresholdPresets.map(({ id, name, threshold }, key) => ({
      key,
      id,
      name,
      threshold: String(threshold),
    })),
    rankingSize: String(settings.rankingSize),
    nicknameMinLength: String(settings.nicknameMinLength),
    nicknameMaxLength: String(settings.nicknameMaxLength),
    abandonedCareerDays: String(settings.abandonedCareerDays),
    nextKey: settings.thresholdPresets.length,
  };
}

export function blankPreset(key: number): PresetForm {
  return { key, id: '', name: '', threshold: '10' };
}

function isHttps(text: string): boolean {
  try {
    return (
      new URL(text).protocol === 'https:' &&
      text.toLowerCase().startsWith('https://')
    );
  } catch {
    return false;
  }
}

/** What is wrong with the support link, in Polish; the game shows it as a link. */
export function supportLinkProblem(link: string): string | null {
  const text = link.trim();
  if (text === '') return null;
  if (textLength(text) > LIMITS.supportLinkMaxLength) {
    return `Za długi: najwyżej ${LIMITS.supportLinkMaxLength} znaków.`;
  }
  if (oneLineProblem(text))
    return 'Adres ma być jedną linią, bez znaków sterujących.';
  return isHttps(text)
    ? null
    : 'Wpisz adres zaczynający się od https:// albo zostaw pole puste.';
}

export type CheckedOther = { settings: OtherSettings } | { problems: Problems };

/**
 * Checks the form the way the API does (docs/17-admin-settings.md). What needs the
 * nickname phrases (the nickname limits against them) is left to the API.
 */
export function checkOther(form: OtherForm): CheckedOther {
  const problems: Problems = {};
  const whole = (path: string, text: string, min: number, max: number) => {
    const problem = numberProblem(text, min, max);
    if (problem) problems[path] = problem;
    return problem === null ? parseWhole(text) : null;
  };

  const link = supportLinkProblem(form.supportLink);
  if (link) problems['supportLink'] = link;

  const rankingSize = whole(
    'rankingSize',
    form.rankingSize,
    1,
    LIMITS.maxRankingSize,
  );
  const maxLength = whole(
    'nicknameMaxLength',
    form.nicknameMaxLength,
    3,
    LIMITS.maxNicknameLength,
  );
  const minLength = whole(
    'nicknameMinLength',
    form.nicknameMinLength,
    1,
    maxLength ?? LIMITS.maxNicknameLength,
  );
  const days = whole(
    'abandonedCareerDays',
    form.abandonedCareerDays,
    1,
    LIMITS.maxAbandonedCareerDays,
  );

  if (form.presets.length > LIMITS.maxThresholdPresets) {
    problems['thresholdPresets'] =
      `Najwyżej ${LIMITS.maxThresholdPresets} progów.`;
  }
  const presets: ThresholdPreset[] = [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  form.presets.forEach((preset, index) => {
    const at = `thresholdPresets.${index}`;
    const name = preset.name.trim().normalize('NFC');
    const idIssue = idProblem(preset.id);
    if (idIssue) problems[`${at}.id`] = idIssue;
    else if (seenIds.has(preset.id)) {
      problems[`${at}.id`] = 'Taki identyfikator już jest w innym progu.';
    }
    seenIds.add(preset.id);
    const nameIssue = nameProblem(preset.name);
    if (nameIssue) problems[`${at}.name`] = nameIssue;
    else if (seenNames.has(name.toLowerCase())) {
      problems[`${at}.name`] = 'Taka nazwa już jest w innym progu.';
    }
    seenNames.add(name.toLowerCase());
    const threshold = whole(
      `${at}.threshold`,
      preset.threshold,
      1,
      LIMITS.maxThreshold,
    );
    if (
      threshold !== null &&
      !problems[`${at}.id`] &&
      !problems[`${at}.name`]
    ) {
      presets.push({ id: preset.id, name, threshold });
    }
  });

  if (Object.keys(problems).length > 0) return { problems };
  return {
    settings: {
      supportLink:
        form.supportLink.trim() === '' ? null : form.supportLink.trim(),
      thresholdPresets: presets,
      rankingSize: rankingSize ?? 1,
      nicknameMinLength: minLength ?? 1,
      nicknameMaxLength: maxLength ?? 3,
      abandonedCareerDays: days ?? 1,
    },
  };
}
