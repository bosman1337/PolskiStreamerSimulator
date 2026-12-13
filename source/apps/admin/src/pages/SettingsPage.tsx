import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { GameplaySection } from '../settings/GameplaySection';
import { OtherSection } from '../settings/OtherSection';

/** The settings of the game, for the superadmin (docs/10-admin-panel.md). */
export function SettingsPage() {
  return (
    <Stack spacing={4}>
      <Typography component="h1" variant="h4">
        Ustawienia gry
      </Typography>
      <GameplaySection />
      <OtherSection />
    </Stack>
  );
}
