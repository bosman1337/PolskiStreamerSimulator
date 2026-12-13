import type { EffectKind, EquipmentItem } from '@pss/shared';
import { EQUIPMENT_ITEMS } from '@pss/shared';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  describeEffect,
  effectFromDraft,
  EFFECT_KIND_LABELS,
  emptyDraft,
  ITEM_LABELS,
  outcomeEffectFromDraft,
  type EffectDraft,
} from './effects';

/** A status a `grantStatus` effect may name: the ones that are not hidden. */
export interface StatusOption {
  id: string;
  name: string;
}

interface EffectsEditorProps {
  /** Names the group of fields to assistive technology: "Efekty tygodniowe". */
  label: string;
  drafts: readonly EffectDraft[];
  onChange: (drafts: EffectDraft[]) => void;
  /** The kinds the "add" and "kind" lists offer. */
  kinds: readonly EffectKind[];
  /** For `grantStatus`; leave empty when the kinds have none. */
  statuses?: readonly StatusOption[];
  /** One sentence per row that is wrong (by position), from the check or from the API. */
  problems: readonly (string | null | undefined)[];
  /** What is wrong with the list as a whole ("add at least one effect"). */
  listProblem?: string | null;
  max: number;
  emptyText: string;
  /** The weekly kinds of an outcome say for how many weeks they last. */
  withWeeks?: boolean;
}

const VALUE_LABELS: Partial<Record<EffectKind, string>> = {
  money: 'Kwota (zł)',
  subscriptions: 'Liczba subów',
  subscriptionsPercent: 'Procent subów',
  odklejka: 'Zmiana odklejki',
  equipment: 'Zmiana poziomów',
  growth: 'Procent wzrostu',
  weeklyPayment: 'Kwota co tydzień (zł)',
};

/**
 * The editor of the effects of a status or a sponsor: one row per effect with the
 * fields its kind needs, a sentence that says what the row does (the way the game
 * will show it), and the sentence of what is wrong with a row. Numbers are typed
 * as text and checked when the form is saved.
 */
export function EffectsEditor({
  label,
  drafts,
  onChange,
  kinds,
  statuses = [],
  problems,
  listProblem = null,
  max,
  emptyText,
  withWeeks = false,
}: EffectsEditorProps) {
  const update = (index: number, next: EffectDraft) =>
    onChange(drafts.map((draft, at) => (at === index ? next : draft)));
  const statusName = (id: string) =>
    statuses.find((status) => status.id === id)?.name ?? 'wybrany status';

  return (
    <Stack component="fieldset" spacing={2} sx={{ border: 0, p: 0, m: 0 }}>
      <legend>{label}</legend>
      {listProblem && (
        <Typography color="error" role="alert">
          {listProblem}
        </Typography>
      )}
      {drafts.length === 0 && (
        <Typography color="text.secondary">{emptyText}</Typography>
      )}
      {drafts.map((draft, index) => {
        const checked = (withWeeks ? outcomeEffectFromDraft : effectFromDraft)(
          draft,
        );
        const problem = problems[index];
        return (
          <Stack
            key={index}
            component="div"
            role="group"
            aria-label={`Efekt ${index + 1}`}
            spacing={1}
            sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}
          >
            <TextField
              select
              label="Rodzaj efektu"
              value={draft.kind}
              onChange={(event) =>
                update(index, emptyDraft(event.target.value as EffectKind))
              }
            >
              {kinds.map((kind) => (
                <MenuItem key={kind} value={kind}>
                  {EFFECT_KIND_LABELS[kind]}
                </MenuItem>
              ))}
            </TextField>
            <EffectFields
              draft={draft}
              onChange={(next) => update(index, next)}
              statuses={statuses}
              invalid={Boolean(problem)}
              withWeeks={withWeeks}
            />
            {problem ? (
              <Typography variant="caption" color="error" role="alert">
                {problem}
              </Typography>
            ) : (
              'effect' in checked && (
                <Typography variant="caption" color="text.secondary">
                  Efekt: {describeEffect(checked.effect, statusName)}
                </Typography>
              )
            )}
            <Button
              size="small"
              color="error"
              sx={{ alignSelf: 'flex-start' }}
              onClick={() => onChange(drafts.filter((_, at) => at !== index))}
            >
              {`Usuń efekt ${index + 1}`}
            </Button>
          </Stack>
        );
      })}
      <Button
        variant="outlined"
        sx={{ alignSelf: 'flex-start' }}
        disabled={drafts.length >= max}
        onClick={() => onChange([...drafts, emptyDraft(kinds[0] ?? 'money')])}
      >
        {drafts.length >= max ? `Najwyżej ${max} efektów` : 'Dodaj efekt'}
      </Button>
    </Stack>
  );
}

function EffectFields({
  draft,
  onChange,
  statuses,
  invalid,
  withWeeks,
}: {
  draft: EffectDraft;
  onChange: (draft: EffectDraft) => void;
  statuses: readonly StatusOption[];
  invalid: boolean;
  withWeeks: boolean;
}) {
  if (draft.kind === 'endCareer') {
    return (
      <Typography color="text.secondary">
        Kariera kończy się od razu, bez dodatkowych ustawień.
      </Typography>
    );
  }
  if (draft.kind === 'grantStatus') {
    return (
      <TextField
        select
        label="Status"
        value={draft.statusId}
        onChange={(event) =>
          onChange({ ...draft, statusId: event.target.value })
        }
        error={invalid}
        helperText={
          statuses.length === 0
            ? 'Nie ma jeszcze żadnego statusu, który można nadać.'
            : undefined
        }
      >
        {statuses.map(({ id, name }) => (
          <MenuItem key={id} value={id}>
            {name}
          </MenuItem>
        ))}
      </TextField>
    );
  }
  return (
    <Stack direction="row" spacing={2}>
      {draft.kind === 'equipment' && (
        <TextField
          select
          label="Sprzęt"
          value={draft.item}
          onChange={(event) =>
            onChange({ ...draft, item: event.target.value as EquipmentItem })
          }
        >
          {EQUIPMENT_ITEMS.map((item) => (
            <MenuItem key={item} value={item}>
              {ITEM_LABELS[item]}
            </MenuItem>
          ))}
        </TextField>
      )}
      <TextField
        label={VALUE_LABELS[draft.kind] ?? 'Wartość'}
        value={draft.value}
        onChange={(event) => onChange({ ...draft, value: event.target.value })}
        error={invalid}
        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        required
      />
      {draft.kind === 'subscriptionsPercent' && (
        <TextField
          label="Minimum (opcjonalnie)"
          value={draft.minimum}
          onChange={(event) =>
            onChange({ ...draft, minimum: event.target.value })
          }
          error={invalid}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
      )}
      {withWeeks &&
        (draft.kind === 'growth' || draft.kind === 'weeklyPayment') && (
          <TextField
            label="Liczba tygodni"
            value={draft.weeks}
            onChange={(event) =>
              onChange({ ...draft, weeks: event.target.value })
            }
            error={invalid}
            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
            required
          />
        )}
    </Stack>
  );
}
