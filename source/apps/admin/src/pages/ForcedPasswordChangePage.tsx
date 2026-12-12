import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useAuth } from '../auth/useAuth';
import { ChangePasswordForm } from './ChangePasswordForm';

/** Shown until the first password is replaced; nothing else is reachable meanwhile. */
export function ForcedPasswordChangePage() {
  const { logout } = useAuth();

  return (
    <Container maxWidth="sm" component="main" sx={{ py: 8 }}>
      <Paper sx={{ p: 4 }}>
        <Stack spacing={2}>
          <Typography component="h1" variant="h5">
            Zmień hasło
          </Typography>
          <Typography>
            To jest Twoje pierwsze logowanie. Zanim przejdziesz dalej, ustaw
            własne hasło.
          </Typography>
          <ChangePasswordForm />
          <Button
            variant="text"
            onClick={() => void logout()}
            sx={{ alignSelf: 'flex-start' }}
          >
            Wyloguj
          </Button>
        </Stack>
      </Paper>
    </Container>
  );
}
