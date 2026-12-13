import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import type { NumberRange } from '@pss/shared';
import { useId } from 'react';

/** What is typed in the two fields of a range: kept as text, so a half-typed number is fine. */
export interface RangeText {
  from: string;
  to: string;
}

export function rangeToText(range: NumberRange | undefined): RangeText {
  return range
    ? { from: String(range.from), to: String(range.to) }
    : { from: '0', to: '100' };
}

/** The range as numbers, or what is wrong with it in Polish. */
export function parseRange(
  text: RangeText,
  max = 100,
  min = 0,
): { range: NumberRange } | { problem: string } {
  const from = Number(text.from);
  const to = Number(text.to);
  const whole = (value: string, number: number) =>
    value.trim() !== '' && Number.isInteger(number);
  if (!whole(text.from, from) || !whole(text.to, to)) {
    return { problem: 'Wpisz liczby całkowite w obu polach.' };
  }
  if (from < min || to > max) {
    return { problem: `Liczby muszą być od ${min} do ${max}.` };
  }
  if (from > to) {
    return { problem: 'Początek nie może być większy od końca.' };
  }
  return { range: { from, to } };
}

interface RangeFieldsProps {
  label: string;
  value: RangeText;
  onChange: (value: RangeText) => void;
  problem: string | null;
  help: string;
}

/** Two number fields, "od" and "do", under one label, with one sentence of error or help. */
export function RangeFields({
  label,
  value,
  onChange,
  problem,
  help,
}: RangeFieldsProps) {
  const noteId = useId();
  const input = { inputMode: 'numeric' as const, 'aria-describedby': noteId };
  return (
    <Stack component="fieldset" spacing={1} sx={{ border: 0, p: 0, m: 0 }}>
      <legend>{label}</legend>
      <Stack direction="row" spacing={2}>
        <TextField
          label={`${label}, od`}
          value={value.from}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
          error={problem !== null}
          slotProps={{ htmlInput: input }}
          required
        />
        <TextField
          label={`${label}, do`}
          value={value.to}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
          error={problem !== null}
          slotProps={{ htmlInput: input }}
          required
        />
      </Stack>
      <Typography
        id={noteId}
        variant="caption"
        color={problem ? 'error' : 'text.secondary'}
      >
        {problem ?? help}
      </Typography>
    </Stack>
  );
}
