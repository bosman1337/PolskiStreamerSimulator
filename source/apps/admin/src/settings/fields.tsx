import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { memo, useId, type ReactNode } from 'react';
import type { NumberSpec } from './gameplayChecks';

interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** What is wrong with it; replaces the help while there is something. */
  problem: string | undefined;
  help?: string;
}

/** A whole number as text, so a half-typed one is fine; the error or the help under it. */
export const NumberField = memo(function NumberField({
  label,
  value,
  onChange,
  problem,
  help,
}: NumberFieldProps) {
  return (
    <TextField
      size="small"
      label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      error={problem !== undefined}
      helperText={problem ?? help}
      slotProps={{ htmlInput: { inputMode: 'numeric' } }}
      required
    />
  );
});

interface BoundNumberFieldProps {
  /** The identity of the field, so a form passes one stable `onChange` for all its fields. */
  fieldKey: string;
  label: string;
  value: string;
  onChange: (fieldKey: string, value: string) => void;
  problem: string | undefined;
  help?: string;
}

/** A `NumberField` that knows its identity, so it can be memoized behind one stable callback. */
export const BoundNumberField = memo(function BoundNumberField({
  fieldKey,
  label,
  value,
  onChange,
  problem,
  help,
}: BoundNumberFieldProps) {
  return (
    <NumberField
      label={label}
      value={value}
      onChange={(next) => onChange(fieldKey, next)}
      problem={problem}
      help={help}
    />
  );
});

/** A number of the form with its name, limits and help from the table of specs. */
export const SpecField = memo(function SpecField({
  spec,
  fieldKey,
  value,
  onChange,
  problem,
}: {
  spec: NumberSpec;
  fieldKey: string;
  value: string;
  onChange: (fieldKey: string, value: string) => void;
  problem: string | undefined;
}) {
  return (
    <BoundNumberField
      fieldKey={fieldKey}
      label={spec.label}
      help={spec.help}
      value={value}
      onChange={onChange}
      problem={problem}
    />
  );
});

interface FieldGroupProps {
  title: string;
  children: ReactNode;
  /** About the whole group, e.g. the highest possible score. */
  problem?: string | undefined;
  /** Says what the group is for. */
  note?: string;
  /** Fields side by side (the default), or one under another for bigger blocks. */
  layout?: 'grid' | 'stack';
}

/** A group of fields under one legend; its own error is read with the legend. */
export function FieldGroup({
  title,
  children,
  problem,
  note,
  layout = 'grid',
}: FieldGroupProps) {
  const noteId = useId();
  const text = problem ?? note;
  return (
    <Stack
      component="fieldset"
      spacing={1.5}
      aria-describedby={text ? noteId : undefined}
      sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}
    >
      <Typography component="legend" variant="h6">
        {title}
      </Typography>
      {text && (
        <Typography
          id={noteId}
          variant="body2"
          role={problem ? 'alert' : undefined}
          color={problem ? 'error' : 'text.secondary'}
        >
          {text}
        </Typography>
      )}
      {layout === 'grid' ? (
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            gap: 2,
          }}
        >
          {children}
        </Box>
      ) : (
        <Stack spacing={2}>{children}</Stack>
      )}
    </Stack>
  );
}
