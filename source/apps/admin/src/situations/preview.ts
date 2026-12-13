import {
  EQUIPMENT_FOR_SITUATION_TYPE,
  type Gender,
  type ResultTier,
} from '@pss/shared';
import {
  describeEffect,
  ITEM_LABELS,
  outcomeEffectFromDraft,
} from '../content/effects';
import { previewText } from '../content/placeholders';
import { parseRange } from '../content/RangeFields';
import { SITUATION_TYPE_OPTIONS, TIER_LABELS } from './labels';
import type {
  ChoiceDraft,
  OutcomeDraft,
  SituationDraft,
} from './situationDraft';

/** The results as the game lists them: the best first. */
const TIERS_BEST_FIRST: readonly ResultTier[] = [
  'criticalSuccess',
  'success',
  'failure',
  'criticalFailure',
];

/** One possible result of a choice: what the player reads and what it does. */
export interface PreviewResult {
  /** "Sukces", "Krytyczna porażka", "Na pewno" for a choice without a roll. */
  title: string;
  /** The outcome text, filled in; empty while the author has written nothing. */
  text: string;
  /** The effects in words, "bez zmian" when there are none. */
  effects: string;
}

export interface PreviewChoice {
  label: string;
  /** The facts of the choice card: type and item, threshold, cost. */
  facts: string[];
  /** What the player must have to take the choice; empty when nothing. */
  requirements: string[];
  results: PreviewResult[];
}

export interface Preview {
  text: string;
  choices: PreviewChoice[];
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function cost(draft: ChoiceDraft): string {
  const value = Number(draft.cost);
  return draft.cost.trim() !== '' && Number.isFinite(value)
    ? `Koszt ${value} zł`
    : 'Koszt: wpisz liczbę';
}

function facts(choice: ChoiceDraft): string[] {
  if (choice.kind === 'noRoll') return ['Bez rzutu', cost(choice)];
  const type = SITUATION_TYPE_OPTIONS.find(
    ({ value }) => value === choice.situationType,
  );
  const item = ITEM_LABELS[EQUIPMENT_FOR_SITUATION_TYPE[choice.situationType]];
  return [
    `${type?.label.split(' (')[0] ?? ''}: ${item.toLowerCase()} daje bonus zależny od poziomu`,
    choice.threshold.trim() === ''
      ? 'Próg: wpisz liczbę'
      : `Próg ${choice.threshold.trim()}`,
    cost(choice),
  ];
}

function requirements(
  choice: ChoiceDraft,
  statusName: (id: string) => string,
): string[] {
  const needs: string[] = [];
  if (choice.needsOdklejka) {
    const parsed = parseRange(choice.odklejka);
    needs.push(
      'range' in parsed
        ? `odklejka od ${parsed.range.from} do ${parsed.range.to}`
        : 'odklejka: popraw zakres',
    );
  }
  if (choice.statusId !== '')
    needs.push(`status „${statusName(choice.statusId)}”`);
  return needs;
}

function effectsText(
  outcome: OutcomeDraft,
  statusName: (id: string) => string,
): string {
  if (outcome.effects.length === 0) return 'bez zmian';
  return outcome.effects
    .map((draft) => {
      const checked = outcomeEffectFromDraft(draft);
      return 'effect' in checked
        ? describeEffect(checked.effect, statusName)
        : 'efekt do poprawienia';
    })
    .join(', ');
}

function result(
  title: string,
  outcome: OutcomeDraft,
  statusName: (id: string) => string,
  gender: Gender,
): PreviewResult {
  return {
    title,
    text: previewText(outcome.text.trim(), gender),
    effects: effectsText(outcome, statusName),
  };
}

/**
 * What the player will read of the situation the form holds: the text with example
 * values in the place of the variables, each choice with the facts of its card and the
 * requirements, and what each result says and does. The numbers a roll depends on, the
 * bonus of the equipment and the chance, are the game's: the form does not know the
 * player.
 */
export function buildPreview(
  draft: SituationDraft,
  statusName: (id: string) => string,
  gender: Gender,
): Preview {
  return {
    text: previewText(draft.text.trim(), gender),
    choices: draft.choices.map((choice) => ({
      label: previewText(choice.label.trim(), gender),
      facts: facts(choice),
      requirements: requirements(choice, statusName),
      results:
        choice.kind === 'noRoll'
          ? [result('Na pewno', choice.outcome, statusName, gender)]
          : TIERS_BEST_FIRST.map((tier) =>
              result(
                capitalize(TIER_LABELS[tier]),
                choice.outcomes[tier],
                statusName,
                gender,
              ),
            ),
    })),
  };
}
