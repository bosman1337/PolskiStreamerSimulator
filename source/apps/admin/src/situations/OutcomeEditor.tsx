import { ADMIN_SITUATION_LIMITS } from '@pss/shared';
import Stack from '@mui/material/Stack';
import { EFFECT_KIND_LABELS, type EffectDraft } from '../content/effects';
import { EffectsEditor, type StatusOption } from '../content/EffectsEditor';
import { PlaceholderField } from './PlaceholderField';
import { rowProblem } from './problems';
import type { OutcomeDraft, Problems } from './situationDraft';

const ALL_KINDS = Object.keys(EFFECT_KIND_LABELS) as EffectDraft['kind'][];

interface OutcomeEditorProps {
  /** Names the group: "Wybór 1: sukces". */
  legend: string;
  outcome: OutcomeDraft;
  /** The path of the outcome in the request, e.g. `choices.0.outcomes.success`. */
  at: string;
  problems: Problems;
  statuses: readonly StatusOption[];
  /** A choice without a roll needs a negative effect. */
  noRoll: boolean;
  onChange: (outcome: OutcomeDraft) => void;
}

/** What happens on one result of a choice: a text and the effects. */
export function OutcomeEditor({
  legend,
  outcome,
  at,
  problems,
  statuses,
  noRoll,
  onChange,
}: OutcomeEditorProps) {
  return (
    <Stack
      component="fieldset"
      spacing={2}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, m: 0 }}
    >
      <legend>{legend}</legend>
      <PlaceholderField
        label="Tekst wyniku"
        value={outcome.text}
        onChange={(text) => onChange({ ...outcome, text })}
        problem={problems[`${at}.text`]}
        rule="full"
        max={ADMIN_SITUATION_LIMITS.outcomeTextMaxLength}
        required
      />
      <EffectsEditor
        label={`Efekty: ${legend}`}
        drafts={outcome.effects}
        onChange={(effects) => onChange({ ...outcome, effects })}
        kinds={ALL_KINDS}
        statuses={statuses}
        problems={outcome.effects.map((_, index) =>
          rowProblem(problems, at, index),
        )}
        listProblem={problems[`${at}.effects`] ?? null}
        max={ADMIN_SITUATION_LIMITS.maxOutcomeEffects}
        emptyText={
          noRoll
            ? 'Wybór bez rzutu potrzebuje co najmniej jednego efektu ujemnego.'
            : 'Bez efektów wynik tylko opisuje, co się stało.'
        }
        withWeeks
      />
    </Stack>
  );
}
