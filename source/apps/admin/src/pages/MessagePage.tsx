import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

export function PlaceholderPage({ title }: { title: string }) {
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">
        {title}
      </Typography>
      <Alert severity="info">Ten ekran jest jeszcze w budowie.</Alert>
    </Stack>
  );
}

export function ForbiddenPage() {
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">
        Brak uprawnień
      </Typography>
      <Alert severity="warning">Ten ekran jest tylko dla superadmina.</Alert>
    </Stack>
  );
}

export function NotFoundPage() {
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">
        Nie znaleziono strony
      </Typography>
      <Typography>Sprawdź adres albo wybierz ekran z menu.</Typography>
    </Stack>
  );
}
