import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import {
  ADMIN_ACCOUNTS_PATH,
  ADMIN_PASSWORD_MIN_LENGTH,
  type AdminAccount,
  type CreateAdminAccountRequest,
  type ResetAdminPasswordRequest,
} from '@pss/shared';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { FormDialog } from '../content/FormDialog';
import { saveProblem } from '../content/saveProblem';
import { describeFailure } from '../errors';
import { loginProblem, normalizedLogin, passwordProblem } from './checks';
import { generatePassword } from './passwords';

interface AccountDialogProps {
  /** Set for a new first password of that admin; without it the dialog makes a new account. */
  resetFor?: AdminAccount;
  /** The account the call answered with. */
  onSaved: (account: AdminAccount) => void;
  /** The account is gone (404): the list has to be loaded again. */
  onGone: () => void;
  onClose: () => void;
}

const TAKEN_LOGIN = 'Ten login jest już zajęty.';

/**
 * The window of a new admin account and of a new first password. The password is typed, or
 * generated in the browser and shown so it can be copied; it lives in this window's state
 * only, and is gone when the window closes (docs/22-admin-accounts.md, "For the panel").
 */
export function AccountDialog({
  resetFor,
  onSaved,
  onGone,
  onClose,
}: AccountDialogProps) {
  const { call } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const creating = resetFor === undefined;

  const generate = () => {
    setPassword(generatePassword());
    setVisible(true);
    setCopied(false);
    setProblems((old) => ({ ...old, password: '' }));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setFormProblem(
        'Nie udało się skopiować. Zaznacz hasło i skopiuj je ręcznie.',
      );
    }
  };

  const submit = async () => {
    setFormProblem(null);
    const found: Record<string, string> = {};
    const loginText = creating ? loginProblem(login) : null;
    if (loginText) found.login = loginText;
    const passwordText = passwordProblem(password);
    if (passwordText) found.password = passwordText;
    setProblems(found);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    const result = creating
      ? await call<AdminAccount>(ADMIN_ACCOUNTS_PATH, {
          method: 'POST',
          body: {
            login: normalizedLogin(login),
            password,
          } satisfies CreateAdminAccountRequest,
        })
      : await call<AdminAccount>(
          `${ADMIN_ACCOUNTS_PATH}/${resetFor.id}/reset-password`,
          {
            method: 'POST',
            body: { password } satisfies ResetAdminPasswordRequest,
          },
        );
    setSaving(false);

    if (result.ok) {
      onSaved(result.data);
    } else if (result.code === 'not_found') {
      onGone();
    } else if (result.code === 'password_too_short') {
      setProblems({
        password: `Hasło musi mieć co najmniej ${ADMIN_PASSWORD_MIN_LENGTH} znaków.`,
      });
    } else if (result.code === 'conflict') {
      if (creating) setProblems({ login: TAKEN_LOGIN });
      else setFormProblem('Konta superadmina nie można zmienić z tego ekranu.');
    } else if (result.code === 'validation_failed') {
      const problem = saveProblem(result, {
        fields: {
          login:
            'Login jest nieprawidłowy: od 3 do 32 małych liter, cyfr lub . _ -, nie „system”.',
          password: 'Hasło jest nieprawidłowe.',
        },
        conflict: TAKEN_LOGIN,
      });
      setProblems(problem.fields);
      setFormProblem(problem.form);
    } else {
      setFormProblem(describeFailure(result));
    }
  };

  return (
    <FormDialog
      title={
        creating ? 'Nowe konto administratora' : `Nowe hasło: ${resetFor.login}`
      }
      saving={saving}
      problem={formProblem}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {creating && (
        <TextField
          label="Login"
          autoComplete="off"
          required
          value={login}
          onChange={(event) => setLogin(event.target.value)}
          error={Boolean(problems.login)}
          helperText={
            problems.login ?? 'Od 3 do 32 znaków: małe litery, cyfry oraz . _ -'
          }
        />
      )}
      <TextField
        label="Pierwsze hasło"
        type={visible ? 'text' : 'password'}
        autoComplete="new-password"
        required
        value={password}
        onChange={(event) => {
          setPassword(event.target.value);
          setCopied(false);
        }}
        error={Boolean(problems.password)}
        helperText={
          problems.password ||
          `Co najmniej ${ADMIN_PASSWORD_MIN_LENGTH} znaków. Przekaż je administratorowi poza panelem; ma je zmienić przy pierwszym logowaniu.`
        }
      />
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', flexWrap: 'wrap' }}
      >
        <Button onClick={generate}>Wygeneruj hasło</Button>
        <Button onClick={() => void copy()} disabled={password === ''}>
          {copied ? 'Skopiowano' : 'Kopiuj hasło'}
        </Button>
        <FormControlLabel
          control={
            <Switch
              checked={visible}
              onChange={(event) => setVisible(event.target.checked)}
            />
          }
          label="Pokaż hasło"
        />
      </Stack>
    </FormDialog>
  );
}
