import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import type { ScoreBreakdown } from '@pss/shared';

const LINES: {
  key: 'subscriptions' | 'money' | 'equipment' | 'weeks';
  label: string;
}[] = [
  { key: 'subscriptions', label: 'Subskrypcje' },
  { key: 'money', label: 'Kasa (zł)' },
  { key: 'equipment', label: 'Poziomy sprzętu ponad pierwszy' },
  { key: 'weeks', label: 'Przeżyte tygodnie' },
];

const number = (value: number) => value.toLocaleString('pl-PL');

/** The score line by line, as the ranking holds it: value × weight = points. */
export function ScoreTable({ score }: { score: ScoreBreakdown }) {
  return (
    <TableContainer component={Paper}>
      <Table size="small" aria-label="Wynik linia po linii">
        <TableHead>
          <TableRow>
            {['Składnik', 'Wartość', 'Waga', 'Punkty'].map((header) => (
              <TableCell key={header} component="th" scope="col">
                {header}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {LINES.map(({ key, label }) => (
            <TableRow key={key}>
              <TableCell>{label}</TableCell>
              <TableCell>{number(score[key].value)}</TableCell>
              <TableCell>{number(score[key].weight)}</TableCell>
              <TableCell>{number(score[key].points)}</TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell colSpan={3}>Suma punktów</TableCell>
            <TableCell>{number(score.sum)}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={3}>Mnożnik punktu startu</TableCell>
            <TableCell>{`${score.multiplierPercent}%`}</TableCell>
          </TableRow>
          <TableRow>
            <TableCell colSpan={3}>
              <strong>Wynik</strong>
            </TableCell>
            <TableCell>
              <strong>{number(score.total)}</strong>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </TableContainer>
  );
}
