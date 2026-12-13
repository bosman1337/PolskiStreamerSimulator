import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import {
  PLACEHOLDERS,
  previewText,
  type PlaceholderInfo,
} from '../content/placeholders';

const HEADERS = ['Zmienna', 'Co wstawia', 'Przykład', 'Gdzie działa'];

function Example({ info }: { info: PlaceholderInfo }) {
  const gendered = info.forms;
  return (
    <>
      <Typography
        component="div"
        variant="body2"
        sx={{ fontFamily: 'monospace' }}
      >
        {info.example}
      </Typography>
      <Typography component="div" variant="body2">
        {gendered
          ? `Gracz: ${previewText(info.example, 'male')}, graczka: ${previewText(info.example, 'female')}`
          : `Gracz zobaczy: ${previewText(info.example)}`}
      </Typography>
    </>
  );
}

/**
 * The list of the variables a text may hold, with what each is replaced with and an
 * example (docs/10-admin-panel.md, "Placeholder reference"). The same list drives the
 * palette of every text field.
 */
export function PlaceholdersPage() {
  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4">
        Zmienne w tekstach
      </Typography>
      <Typography>
        Zmienne wstawia się z listy „Zmienna” obok pola tekstu, nie wpisuje ich
        ręcznie. Gra zamienia je na dane gracza i wylosowane postaci. Ta sama
        postać poboczna występuje w tekście sytuacji, jej wyborach i wynikach.
      </Typography>
      <TableContainer component={Paper}>
        <Table size="small" aria-label="Zmienne w tekstach">
          <TableHead>
            <TableRow>
              {HEADERS.map((header) => (
                <TableCell key={header} component="th" scope="col">
                  {header}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {PLACEHOLDERS.map((info) => (
              <TableRow key={info.token}>
                <TableCell sx={{ fontFamily: 'monospace' }}>
                  {info.token}
                </TableCell>
                <TableCell>
                  <strong>{info.name}.</strong> {info.description}
                </TableCell>
                <TableCell>
                  <Example info={info} />
                </TableCell>
                <TableCell>
                  {info.inChat
                    ? 'Wszędzie, także w wiadomościach czatu.'
                    : 'Teksty i wybory sytuacji, wyniki, opisy statusów i sponsorów. Nie w czacie.'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Typography variant="body2" color="text.secondary">
        Nazwy, tytuły i notatki o źródle nie przyjmują zmiennych.
      </Typography>
    </Stack>
  );
}
