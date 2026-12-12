import { useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import {
  ADMIN_PASSWORD_MAX_LENGTH,
  ADMIN_PASSWORD_MIN_LENGTH,
} from '@pss/shared';
import { useAuth } from '../auth/useAuth';
import { describeFailure } from '../errors';

type Fields = { current?: string; next?: string; repeat?: string };

const TOO_SHORT = `Hasło musi mieć co najmniej ${ADMIN_PASSWORD_MIN_LENGTH} znaków.`;
const NOT_NEW = 'Nowe hasło musi być inne niż obecne.';

/** Counted in characters, like the API does. */
function length(value: string): number {
  return [...value].length;
}

function check(current: string, next: string, repeat: string): Fields {
  const problems: Fields = {};
  if (current === '') problems.current = 'Wpisz obecne hasło.';
  if (length(next) < ADMIN_PASSWORD_MIN_LENGTH) problems.next = TOO_SHORT;
  else if (length(next) > ADMIN_PASSWORD_MAX_LENGTH)
    problems.next = `Hasło może mieć najwyżej ${ADMIN_PASSWORD_MAX_LENGTH} znaków.`;
  else if (next === current) problems.next = NOT_NEW;
  if (repeat !== next) problems.repeat = 'Hasła nie są takie same.';
  return problems;
}

/** The change-password form, for the forced change and for the account screen. */
export function ChangePasswordForm() {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [problems, setProblems] = useState<Fields>({});
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    setFormProblem(null);
    const found = check(current, next, repeat);
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    const result = await changePassword({
      currentPassword: current,
      newPassword: next,
    });
    setSubmitting(false);
    if (result.ok) {
      setCurrent('');
      setNext('');
      setRepeat('');
      setDone(true);
    } else if (result.code === 'wrong_current_password') {
      setProblems({ current: 'Obecne hasło jest nieprawidłowe.' });
    } else if (result.code === 'password_too_short') {
      setProblems({ next: TOO_SHORT });
    } else if (result.code === 'password_not_new') {
      setProblems({ next: NOT_NEW });
    } else {
      setFormProblem(describeFailure(result));
    }
  }

  return (
    <Stack
      component="form"
      spacing={2}
      noValidate
      onSubmit={(event) => void submit(event)}
      sx={{ maxWidth: 420 }}
    >
      {done && <Alert severity="success">Hasło zostało zmienione.</Alert>}
      {formProblem && <Alert severity="error">{formProblem}</Alert>}
      <TextField
        label="Obecne hasło"
        type="password"
        autoComplete="current-password"
        required
        value={current}
        onChange={(event) => setCurrent(event.target.value)}
        error={Boolean(problems.current)}
        helperText={problems.current}
      />
      <TextField
        label="Nowe hasło"
        type="password"
        autoComplete="new-password"
        required
        value={next}
        onChange={(event) => setNext(event.target.value)}
        error={Boolean(problems.next)}
        helperText={
          problems.next ?? `Co najmniej ${ADMIN_PASSWORD_MIN_LENGTH} znaków.`
        }
      />
      <TextField
        label="Powtórz nowe hasło"
        type="password"
        autoComplete="new-password"
        required
        value={repeat}
        onChange={(event) => setRepeat(event.target.value)}
        error={Boolean(problems.repeat)}
        helperText={problems.repeat}
      />
      <Button
        type="submit"
        variant="contained"
        disabled={submitting}
        sx={{ alignSelf: 'flex-start' }}
      >
        {submitting ? 'Zapisywanie…' : 'Zmień hasło'}
      </Button>
    </Stack>
  );
}
