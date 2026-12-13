import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SITUATION_LIMITS,
  RESULT_TIERS,
  type ResultTier,
} from '@pss/shared';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { memo } from 'react';
import type { StatusOption } from '../content/EffectsEditor';
import { RangeFields } from '../content/RangeFields';
import { NumberField } from '../settings/fields';
import { SITUATION_TYPE_OPTIONS, TIER_LABELS } from './labels';
import { OutcomeEditor } from './OutcomeEditor';
import { PlaceholderField } from './PlaceholderField';
import type { ChoiceDraft, ChoiceKind, Problems } from './situationDraft';

interface ChoiceEditorProps {
  choice: ChoiceDraft;
  index: number;
  problems: Problems;
  statuses: readonly StatusOption[];
  /** Stable between renders, so a choice that did not change is not drawn again. */
  onChange: (index: number, next: ChoiceDraft) => void;
  onRemove: (index: number) => void;
  canRemove: boolean;
}

const KIND_LABELS: Record<ChoiceKind, string> = {
  rolled: 'Z rzutem k20',
  noRoll: 'Bez rzutu',
};

/** What is said about the choice as a whole, not about one of its fields. */
const CHOICE_LEVEL = ['', '.id', '.requirements', '.outcomes', '.outcome'];

/** One choice of a situation: its button, cost, requirements and what each result does. */
export const ChoiceEditor = memo(function ChoiceEditor({
  choice,
  index,
  problems,
  statuses,
  onChange,
  onRemove,
  canRemove,
}: ChoiceEditorProps) {
  const at = `choices.${index}`;
  const set = (change: Partial<ChoiceDraft>) =>
    onChange(index, { ...choice, ...change });
  const legend = `Wybór ${index + 1}`;
  const general = CHOICE_LEVEL.map(
    (suffix) => problems[`${at}${suffix}`],
  ).filter((text) => text !== undefined);

  return (
    <Stack
      component="fieldset"
      spacing={2}
      sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2, m: 0 }}
    >
      <Typography component="legend" variant="h6">
        {legend}
      </Typography>
      {general.map((text) => (
        <Typography key={text} color="error" role="alert">
          {text}
        </Typography>
      ))}
      <PlaceholderField
        label="Tekst przycisku"
        value={choice.label}
        onChange={(label) => set({ label })}
        problem={problems[`${at}.label`]}
        rule="full"
        max={ADMIN_SITUATION_LIMITS.labelMaxLength}
        required
      />
      <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <TextField
          select
          size="small"
          label="Rodzaj wyboru"
          value={choice.kind}
          onChange={(event) => set({ kind: event.target.value as ChoiceKind })}
          sx={{ minWidth: 180 }}
        >
          {(Object.keys(KIND_LABELS) as ChoiceKind[]).map((kind) => (
            <MenuItem key={kind} value={kind}>
              {KIND_LABELS[kind]}
            </MenuItem>
          ))}
        </TextField>
        <NumberField
          label="Koszt (zł)"
          value={choice.cost}
          onChange={(cost) => set({ cost })}
          problem={problems[`${at}.cost`]}
          help="Płaci się go zawsze, niezależnie od wyniku."
        />
        {choice.kind === 'rolled' && (
          <>
            <TextField
              select
              size="small"
              label="Rodzaj sytuacji"
              value={choice.situationType}
              onChange={(event) =>
                set({
                  situationType: event.target
                    .value as ChoiceDraft['situationType'],
                })
              }
              error={problems[`${at}.situationType`] !== undefined}
              helperText={
                problems[`${at}.situationType`] ?? 'Sprzęt, który zmienia rzut.'
              }
              sx={{ minWidth: 220 }}
            >
              {SITUATION_TYPE_OPTIONS.map(({ value, label }) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>
            <NumberField
              label="Próg rzutu"
              value={choice.threshold}
              onChange={(threshold) => set({ threshold })}
              problem={problems[`${at}.threshold`]}
              help={`Od 1 do ${ADMIN_SETTINGS_LIMITS.maxThreshold}: tyle trzeba wyrzucić k20 z modyfikatorem.`}
            />
          </>
        )}
      </Stack>
      <Stack spacing={1}>
        <FormControlLabel
          label="Wymaga odklejki w zakresie"
          control={
            <Checkbox
              checked={choice.needsOdklejka}
              onChange={(event) => set({ needsOdklejka: event.target.checked })}
            />
          }
        />
        {choice.needsOdklejka && (
          <RangeFields
            label="Odklejka gracza"
            value={choice.odklejka}
            onChange={(odklejka) => set({ odklejka })}
            problem={problems[`${at}.requirements.odklejka`] ?? null}
            help="Gracz może wybrać tę opcję tylko przy odklejce z tego zakresu."
          />
        )}
        <TextField
          select
          size="small"
          label="Wymagany status"
          value={choice.statusId}
          onChange={(event) => set({ statusId: event.target.value })}
          error={problems[`${at}.requirements.statusId`] !== undefined}
          helperText={
            problems[`${at}.requirements.statusId`] ??
            'Gracz musi mieć ten status, żeby wybrać tę opcję.'
          }
          sx={{ maxWidth: 320 }}
        >
          <MenuItem value="">Brak</MenuItem>
          {statuses.map(({ id, name }) => (
            <MenuItem key={id} value={id}>
              {name}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {choice.kind === 'rolled' ? (
        RESULT_TIERS.map((tier: ResultTier) => (
          <OutcomeEditor
            key={tier}
            legend={`${legend}: ${TIER_LABELS[tier]}`}
            outcome={choice.outcomes[tier]}
            at={`${at}.outcomes.${tier}`}
            problems={problems}
            statuses={statuses}
            noRoll={false}
            onChange={(outcome) =>
              set({ outcomes: { ...choice.outcomes, [tier]: outcome } })
            }
          />
        ))
      ) : (
        <OutcomeEditor
          legend={`${legend}: wynik`}
          outcome={choice.outcome}
          at={`${at}.outcome`}
          problems={problems}
          statuses={statuses}
          noRoll
          onChange={(outcome) => set({ outcome })}
        />
      )}
      <Button
        color="error"
        sx={{ alignSelf: 'flex-start' }}
        disabled={!canRemove}
        onClick={() => onRemove(index)}
      >
        {`Usuń wybór ${index + 1}`}
      </Button>
    </Stack>
  );
});
