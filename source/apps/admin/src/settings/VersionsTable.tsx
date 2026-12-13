import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import type { GameplaySettingsVersion } from '@pss/shared';

/** "13.12.2026, 10:30": the day and the time of a save, in the browser's zone. */
function savedAt(createdAt: string): string {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime())
    ? createdAt
    : date.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
}

interface VersionsTableProps {
  /** Every version, the newest first. */
  versions: readonly GameplaySettingsVersion[];
  /** Puts the settings of this version into the form; saving them makes a new version. */
  onUse: (version: GameplaySettingsVersion) => void;
}

/**
 * The history of the gameplay settings. No version is ever edited or removed: an older
 * one comes back by being saved again, as a new version.
 */
export function VersionsTable({ versions, onUse }: VersionsTableProps) {
  return (
    <TableContainer component={Paper}>
      <Table size="small" aria-label="Wersje ustawień rozgrywki">
        <TableHead>
          <TableRow>
            <TableCell component="th" scope="col">
              Wersja
            </TableCell>
            <TableCell component="th" scope="col">
              Zapisał
            </TableCell>
            <TableCell component="th" scope="col">
              Kiedy
            </TableCell>
            <TableCell component="th" scope="col">
              Akcje
            </TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {versions.map((version, index) => (
            <TableRow key={version.version}>
              <TableCell>
                {version.version}
                {index === 0 ? ' (bieżąca)' : ''}
              </TableCell>
              <TableCell>{version.createdBy}</TableCell>
              <TableCell>{savedAt(version.createdAt)}</TableCell>
              <TableCell>
                {index === 0 ? null : (
                  <Button
                    size="small"
                    aria-label={`Wczytaj do formularza: wersja ${version.version}`}
                    onClick={() => onUse(version)}
                  >
                    Wczytaj do formularza
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
