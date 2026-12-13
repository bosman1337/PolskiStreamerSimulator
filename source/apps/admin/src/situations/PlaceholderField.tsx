import TextField from '@mui/material/TextField';
import { previewText, type PlaceholderRule } from '../content/placeholders';
import { textLength } from '../content/validation';

interface PlaceholderFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What is wrong with it; replaces the help while there is something. */
  problem: string | undefined;
  /** Whether the text takes variables in {{…}}; the field shows what a player would read. */
  rule: PlaceholderRule;
  max: number;
  required?: boolean;
}

/**
 * A one-line text of a situation with its counter, and, when it holds variables, under it
 * the way a player would read it.
 */
export function PlaceholderField({
  label,
  value,
  onChange,
  problem,
  rule,
  max,
  required = false,
}: PlaceholderFieldProps) {
  const trimmed = value.trim();
  const preview =
    rule !== 'none' && trimmed.includes('{{') ? previewText(trimmed) : null;
  const counter = `${textLength(value)}/${max}`;
  return (
    <TextField
      size="small"
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={problem !== undefined}
      helperText={
        problem ??
        (preview ? `Tak zobaczy go gracz: ${preview} (${counter})` : counter)
      }
      required={required}
      fullWidth
    />
  );
}
