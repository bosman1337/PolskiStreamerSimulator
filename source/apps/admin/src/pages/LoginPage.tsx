import { useState, type FormEvent } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { ADMIN_PASSWORD_MAX_LENGTH } from '@pss/shared';
import { useAuth } from '../auth/useAuth';
import { describeFailure } from '../errors';

export function LoginPage({ expired }: { expired: boolean }) {
  const { login } = useAuth();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [missing, setMissing] = useState({ name: false, password: false });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const next = { name: name.trim() === '', password: password === '' };
    setMissing(next);
    if (next.name || next.password) return;

    setSubmitting(true);
    setProblem(null);
    const result = await login({ login: name.trim(), password });
    // On success the panel moves on and this screen goes away.
    if (!result.ok) {
      setProblem(describeFailure(result));
      setSubmitting(false);
    }
  }

  return (
    <Container maxWidth="xs" component="main" sx={{ py: 8 }}>
      <Paper sx={{ p: 4 }}>
        <Stack
          component="form"
          spacing={2}
          noValidate
          onSubmit={(event) => void submit(event)}
        >
          <Typography component="h1" variant="h5">
            Panel administratora
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Zaloguj się, aby zarządzać treściami gry.
          </Typography>
          {expired && (
            <Alert severity="warning">
              Sesja wygasła. Zaloguj się ponownie.
            </Alert>
          )}
          {problem && <Alert severity="error">{problem}</Alert>}
          <TextField
            label="Login"
            name="login"
            autoComplete="username"
            required
            fullWidth
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={missing.name}
            helperText={missing.name ? 'Wpisz login.' : undefined}
          />
          <TextField
            label="Hasło"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            fullWidth
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={missing.password}
            helperText={missing.password ? 'Wpisz hasło.' : undefined}
            slotProps={{ htmlInput: { maxLength: ADMIN_PASSWORD_MAX_LENGTH } }}
          />
          <Box>
            <Button type="submit" variant="contained" disabled={submitting}>
              {submitting ? 'Logowanie…' : 'Zaloguj'}
            </Button>
          </Box>
        </Stack>
      </Paper>
    </Container>
  );
}
