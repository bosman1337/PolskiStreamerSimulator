import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Stack from '@mui/material/Stack';
import { useId, type FormEvent, type ReactNode } from 'react';

interface FormDialogProps {
  title: string;
  /** The fields. */
  children: ReactNode;
  saving: boolean;
  /** A sentence about the whole form, e.g. a conflict. */
  problem: string | null;
  onSubmit: () => void;
  onClose: () => void;
  maxWidth?: 'sm' | 'md' | 'lg';
}

/**
 * The window of an add or edit form: title, fields, an error about the whole form, and
 * Zapisz / Anuluj. Enter in a field saves; Escape closes (not while saving).
 */
export function FormDialog({
  title,
  children,
  saving,
  problem,
  onSubmit,
  onClose,
  maxWidth = 'sm',
}: FormDialogProps) {
  const titleId = useId();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!saving) onSubmit();
  };

  return (
    <Dialog
      open
      onClose={saving ? undefined : onClose}
      fullWidth
      maxWidth={maxWidth}
      aria-labelledby={titleId}
    >
      <form onSubmit={submit} noValidate>
        <DialogTitle id={titleId}>{title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {problem && <Alert severity="error">{problem}</Alert>}
            {children}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>
            Anuluj
          </Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Zapisuję…' : 'Zapisz'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
