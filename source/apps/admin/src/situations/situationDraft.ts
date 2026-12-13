import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SITUATION_LIMITS,
  RESULT_TIERS,
  type AdminChoiceInput,
  type AdminSituation,
  type AdminSituationInput,
  type Choice,
  type NumberRange,
  type Outcome,
  type ResultTier,
  type SituationType,
} from '@pss/shared';
import {
  draftFromEffect,
  isNegativeEffect,
  outcomeEffectsFromDrafts,
  type EffectDraft,
} from '../content/effects';
import {
  placeholderProblem,
  type PlaceholderRule,
} from '../content/placeholders';
import {
  parseRange,
  rangeToText,
  type RangeText,
} from '../content/RangeFields';
import { oneLineProblem, textLength } from '../content/validation';
import { numberProblem, parseWhole } from '../settings/numbers';

const LIMITS = ADMIN_SITUATION_LIMITS;
const { maxThreshold, maxWeeks } = ADMIN_SETTINGS_LIMITS;

export type ChoiceKind = 'rolled' | 'noRoll';

/** An outcome as the form holds it: its text and the rows of its effects. */
export interface OutcomeDraft {
  text: string;
  effects: EffectDraft[];
}

/**
 * A choice as the form holds it. Both the four outcomes of a roll and the one outcome of a
 * choice without a roll are kept, so switching the kind and back loses nothing; only the
 * ones of the current kind are sent.
 */
export interface ChoiceDraft {
  /** For React only: a choice has no other identity while it is being edited. */
  key: number;
  /** The id of the choice the situation has; null for one that is new. */
  id: string | null;
  kind: ChoiceKind;
  label: string;
  cost: string;
  needsOdklejka: boolean;
  odklejka: RangeText;
  /** '' is "no status needed". */
  statusId: string;
  situationType: SituationType;
  threshold: string;
  outcomes: Record<ResultTier, OutcomeDraft>;
  outcome: OutcomeDraft;
}

export interface SituationDraft {
  title: string;
  text: string;
  enabled: boolean;
  odklejka: RangeText;
  weeksOn: boolean;
  weeks: RangeText;
  /** '' is "no status needed". */
  requiredStatusId: string;
  priority: boolean;
  sourceNote: string;
  choices: ChoiceDraft[];
}

let lastKey = 0;
const nextKey = () => ++lastKey;

const blankOutcome = (): OutcomeDraft => ({ text: '', effects: [] });

export function blankChoice(): ChoiceDraft {
  return {
    key: nextKey(),
    id: null,
    kind: 'rolled',
    label: '',
    cost: '0',
    needsOdklejka: false,
    odklejka: rangeToText(undefined),
    statusId: '',
    situationType: 'talking',
    threshold: '10',
    outcomes: {
      criticalFailure: blankOutcome(),
      failure: blankOutcome(),
      success: blankOutcome(),
      criticalSuccess: blankOutcome(),
    },
    outcome: blankOutcome(),
  };
}

export function blankSituation(): SituationDraft {
  return {
    title: '',
    text: '',
    enabled: true,
    odklejka: rangeToText(undefined),
    weeksOn: false,
    weeks: { from: '1', to: String(maxWeeks) },
    requiredStatusId: '',
    priority: false,
    sourceNote: '',
    choices: [blankChoice(), blankChoice()],
  };
}

const outcomeDraft = ({ text, effects }: Outcome): OutcomeDraft => ({
  text,
  effects: effects.map(draftFromEffect),
});

function choiceDraft(choice: Choice, keepId: boolean): ChoiceDraft {
  const blank = blankChoice();
  const { odklejka } = choice.requirements;
  const common = {
    ...blank,
    id: keepId ? choice.id : null,
    kind: choice.kind,
    label: choice.label,
    cost: String(choice.cost),
    needsOdklejka: odklejka !== null,
    odklejka: rangeToText(odklejka ?? undefined),
    statusId: choice.requirements.statusId ?? '',
  };
  if (choice.kind === 'noRoll') {
    return { ...common, outcome: outcomeDraft(choice.outcome) };
  }
  return {
    ...common,
    situationType: choice.situationType,
    threshold: String(choice.threshold),
    outcomes: Object.fromEntries(
      RESULT_TIERS.map((tier) => [tier, outcomeDraft(choice.outcomes[tier])]),
    ) as Record<ResultTier, OutcomeDraft>,
  };
}

/**
 * A stored situation as the form holds it. A copy (`keepIds` false) has no choice ids, so
 * saving it adds a new situation; the title says it is a copy.
 */
export function draftFromSituation(
  situation: AdminSituation,
  keepIds = true,
): SituationDraft {
  const title = keepIds
    ? situation.title
    : [...`${situation.title} (kopia)`]
        .slice(0, LIMITS.titleMaxLength)
        .join('');
  return {
    title,
    text: situation.text,
    enabled: situation.enabled,
    odklejka: rangeToText(situation.odklejka),
    weeksOn: situation.weeks !== null,
    weeks: situation.weeks
      ? rangeToText(situation.weeks)
      : { from: '1', to: String(maxWeeks) },
    requiredStatusId: situation.requiredStatusId ?? '',
    priority: situation.priority,
    sourceNote: situation.sourceNote ?? '',
    choices: situation.choices.map((choice) => choiceDraft(choice, keepIds)),
  };
}

/** The ids of the statuses a stored situation names: an editor must keep a hidden one. */
export function namedStatuses(situation: AdminSituation | null): string[] {
  if (!situation) return [];
  const effects = (outcome: Outcome) =>
    outcome.effects.flatMap((effect) =>
      effect.kind === 'grantStatus' ? [effect.statusId] : [],
    );
  return [
    ...(situation.requiredStatusId ? [situation.requiredStatusId] : []),
    ...situation.choices.flatMap((choice) => [
      ...(choice.requirements.statusId ? [choice.requirements.statusId] : []),
      ...(choice.kind === 'noRoll'
        ? effects(choice.outcome)
        : RESULT_TIERS.flatMap((tier) => effects(choice.outcomes[tier]))),
    ]),
  ];
}

/** What is wrong, by the path of the field in the request, in Polish. */
export type Problems = Record<string, string>;

function textProblem(
  text: string,
  options: {
    max: number;
    rule: PlaceholderRule;
    /** The sentence for an empty text; without one an empty text is fine. */
    empty?: string;
  },
): string | null {
  const length = textLength(text);
  if (length === 0) return options.empty ?? null;
  if (length > options.max) {
    return `Za długi tekst: najwyżej ${options.max} znaków.`;
  }
  return oneLineProblem(text) ?? placeholderProblem(text, options.rule);
}

/** The effects of one outcome, or the problems of its text and rows, keyed under `at`. */
function checkOutcome(
  draft: OutcomeDraft,
  at: string,
  negative: boolean,
  problems: Problems,
): Outcome | null {
  const text = textProblem(draft.text, {
    max: LIMITS.outcomeTextMaxLength,
    rule: 'full',
    empty: 'Wpisz tekst wyniku.',
  });
  if (text) problems[`${at}.text`] = text;

  const checked = outcomeEffectsFromDrafts(draft.effects);
  if ('problems' in checked) {
    checked.problems.forEach((problem, index) => {
      if (problem) problems[`${at}.effects.${index}`] = problem;
    });
  } else if (negative && !checked.effects.some(isNegativeEffect)) {
    problems[`${at}.effects`] =
      'Wybór bez rzutu musi mieć co najmniej jeden efekt ujemny, czyli stratę dla gracza (odklejka i status nią nie są).';
  }
  return text ||
    'problems' in checked ||
    problems[`${at}.effects`] !== undefined
    ? null
    : { text: draft.text.trim(), effects: checked.effects };
}

interface CheckedChoice {
  input: AdminChoiceInput;
  /** The player can always take it: it costs nothing and asks for nothing. */
  open: boolean;
}

function checkChoice(
  draft: ChoiceDraft,
  index: number,
  problems: Problems,
): CheckedChoice | null {
  const at = `choices.${index}`;
  const before = Object.keys(problems).length;

  const label = textProblem(draft.label, {
    max: LIMITS.labelMaxLength,
    rule: 'full',
    empty: 'Wpisz tekst przycisku.',
  });
  if (label) problems[`${at}.label`] = label;

  const cost = parseWhole(draft.cost);
  const costProblem = numberProblem(draft.cost, 0, LIMITS.maxCost);
  if (costProblem) problems[`${at}.cost`] = costProblem;

  let odklejka: NumberRange | null = null;
  if (draft.needsOdklejka) {
    const parsed = parseRange(draft.odklejka);
    if ('problem' in parsed) {
      problems[`${at}.requirements.odklejka`] = parsed.problem;
    } else {
      // A range of 0–100 asks nothing; the API stores it as no requirement.
      const everything = parsed.range.from === 0 && parsed.range.to === 100;
      odklejka = everything ? null : parsed.range;
    }
  }
  const requirements = {
    odklejka,
    statusId: draft.statusId === '' ? null : draft.statusId,
  };
  const base = {
    ...(draft.id === null ? {} : { id: draft.id }),
    label: draft.label.trim(),
    cost: cost ?? 0,
    requirements,
  };
  const open =
    cost === 0 && odklejka === null && requirements.statusId === null;

  if (draft.kind === 'noRoll') {
    const outcome = checkOutcome(
      draft.outcome,
      `${at}.outcome`,
      true,
      problems,
    );
    return Object.keys(problems).length > before || !outcome
      ? null
      : { input: { ...base, kind: 'noRoll', outcome }, open };
  }

  const thresholdProblem = numberProblem(draft.threshold, 1, maxThreshold);
  if (thresholdProblem) problems[`${at}.threshold`] = thresholdProblem;
  const outcomes = Object.fromEntries(
    RESULT_TIERS.map((tier) => [
      tier,
      checkOutcome(
        draft.outcomes[tier],
        `${at}.outcomes.${tier}`,
        false,
        problems,
      ),
    ]),
  ) as Record<ResultTier, Outcome | null>;
  if (
    Object.keys(problems).length > before ||
    RESULT_TIERS.some((tier) => outcomes[tier] === null)
  ) {
    return null;
  }
  return {
    input: {
      ...base,
      kind: 'rolled',
      situationType: draft.situationType,
      threshold: parseWhole(draft.threshold) ?? 1,
      outcomes: outcomes as Record<ResultTier, Outcome>,
    },
    open,
  };
}

/**
 * The situation the form describes, or what is wrong, by the path the API uses for the same
 * field. The rules are those of docs/21-admin-situations.md; the API checks them again, and
 * the statuses and the choice ids only there.
 */
export function checkSituation(
  draft: SituationDraft,
): { input: AdminSituationInput } | { problems: Problems } {
  const problems: Problems = {};

  const title = textProblem(draft.title, {
    max: LIMITS.titleMaxLength,
    rule: 'none',
    empty: 'Wpisz tytuł.',
  });
  if (title) problems['title'] = title;
  const text = textProblem(draft.text, {
    max: LIMITS.textMaxLength,
    rule: 'full',
    empty: 'Wpisz treść sytuacji.',
  });
  if (text) problems['text'] = text;
  const note = textProblem(draft.sourceNote, {
    max: LIMITS.sourceNoteMaxLength,
    rule: 'none',
  });
  if (note) problems['sourceNote'] = note;

  const odklejka = parseRange(draft.odklejka);
  if ('problem' in odklejka) problems['odklejka'] = odklejka.problem;
  const weeks = draft.weeksOn ? parseRange(draft.weeks, maxWeeks, 1) : null;
  if (weeks && 'problem' in weeks) problems['weeks'] = weeks.problem;

  const choices = draft.choices.map((choice, index) =>
    checkChoice(choice, index, problems),
  );
  if (
    choices.every((choice) => choice !== null) &&
    !choices.some((choice) => choice.open)
  ) {
    problems['choices'] =
      'Co najmniej jeden wybór musi być darmowy i bez wymagań, żeby gracz zawsze miał co wybrać.';
  }

  if (
    Object.keys(problems).length > 0 ||
    'problem' in odklejka ||
    (weeks && 'problem' in weeks)
  ) {
    return { problems };
  }
  return {
    input: {
      title: draft.title.trim(),
      text: draft.text.trim(),
      enabled: draft.enabled,
      odklejka: odklejka.range,
      weeks: weeks && 'range' in weeks ? weeks.range : null,
      requiredStatusId:
        draft.requiredStatusId === '' ? null : draft.requiredStatusId,
      priority: draft.priority,
      sourceNote:
        draft.sourceNote.trim() === '' ? null : draft.sourceNote.trim(),
      choices: choices.flatMap((choice) => (choice ? [choice.input] : [])),
    },
  };
}
