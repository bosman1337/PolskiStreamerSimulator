import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import type { CareerView } from '@pss/shared';
import { effectViewText, statsText } from './describe';
import { END_REASON_LABELS } from './labels';

/** The career behind an entry, as its player sees it at the end (the summary step). */
export function CareerSummary({ career }: { career: CareerView }) {
  const { step } = career;
  const rows: [string, string][] = [
    ['Streamer', career.nickname],
    ['Punkt startu', career.startingPoint.name],
    ['Wersja ustawień', String(career.settingsVersion)],
    [
      'Koniec',
      step.kind === 'summary'
        ? `${END_REASON_LABELS[step.endReason]}, tydzień ${career.week} z ${career.careerLengthWeeks}`
        : `tydzień ${career.week} z ${career.careerLengthWeeks}`,
    ],
    ['Stan na końcu', statsText(career.stats)],
    [
      'Statusy',
      career.statuses.length === 0
        ? 'brak'
        : career.statuses
            .map(
              (status) =>
                `${status.name} (${status.effects.map(effectViewText).join(', ') || 'bez efektów'})`,
            )
            .join('; '),
    ],
    [
      'Sponsor',
      career.activeSponsor === null
        ? 'brak'
        : `${career.activeSponsor.name}, zostało ${career.activeSponsor.weeksLeft} tyg.`,
    ],
  ];
  if (step.kind === 'summary' && step.endingText) {
    rows.push(['Tekst zakończenia', step.endingText]);
  }
  return (
    <List dense aria-label="Kariera">
      {rows.map(([label, value]) => (
        <ListItem key={label} disableGutters>
          <ListItemText primary={label} secondary={value} />
        </ListItem>
      ))}
    </List>
  );
}
