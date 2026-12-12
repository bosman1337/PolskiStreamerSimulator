import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import CssBaseline from '@mui/material/CssBaseline';
import Typography from '@mui/material/Typography';
import { ThemeProvider } from '@mui/material/styles';
import { AuthProvider } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';
import { Shell } from './layout/Shell';
import { ForcedPasswordChangePage } from './pages/ForcedPasswordChangePage';
import { LoginPage } from './pages/LoginPage';
import { theme } from './theme';

/** Which of the panel's states to show: checking, login, forced change, or the panel. */
function AuthGate() {
  const { state } = useAuth();

  if (state.kind === 'checking') {
    return (
      <Box
        role="status"
        sx={{ display: 'flex', gap: 2, alignItems: 'center', p: 4 }}
      >
        <CircularProgress size={24} aria-hidden="true" />
        <Typography>Sprawdzam sesję…</Typography>
      </Box>
    );
  }
  if (state.kind === 'anonymous') return <LoginPage expired={state.expired} />;
  if (state.session.mustChangePassword) return <ForcedPasswordChangePage />;
  return <Shell session={state.session} />;
}

export function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </ThemeProvider>
  );
}
