import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { AdminCareerTimelineItem } from '@pss/shared';
import { ITEM_LABELS } from '../content/effects';
import { plural } from '../text';
import { checkText, effectViewText, money, statsText } from './describe';
import { formatDateTime } from './labels';

/** The weeks of the timeline, in the order they first appear. */
function byWeek(items: AdminCareerTimelineItem[]) {
  const weeks = new Map<number, AdminCareerTimelineItem[]>();
  for (const item of items) {
    weeks.set(item.week, [...(weeks.get(item.week) ?? []), item]);
  }
  return [...weeks];
}

function ItemText({ item }: { item: AdminCareerTimelineItem }) {
  if (item.kind === 'sponsorAnswer') {
    return (
      <ListItemText
        primary={`Sponsor „${item.sponsor.name}”: ${item.accepted ? 'przyjęta oferta' : 'odrzucona oferta'}`}
        secondary={formatDateTime(item.createdAt)}
      />
    );
  }
  if (item.kind === 'purchase') {
    return (
      <ListItemText
        primary={`Zakup: ${ITEM_LABELS[item.item].toLowerCase()} na poziom ${item.level} za ${money(item.cost)}`}
        secondary={formatDateTime(item.createdAt)}
      />
    );
  }
  const { outcome } = item;
  return (
    <ListItemText
      primary={`Wybór ${item.stepNumber}: „${outcome.choice.label}” w sytuacji „${item.situation.title}”`}
      secondary={
        <Stack component="span" spacing={0.5}>
          <span>
            {outcome.check === null ? 'bez rzutu' : checkText(outcome.check)}
            {outcome.cost > 0 && `, koszt ${money(outcome.cost)}`}
          </span>
          <span>{outcome.text}</span>
          <span>
            Skutki:{' '}
            {outcome.effects.length === 0
              ? 'bez zmian'
              : outcome.effects.map(effectViewText).join(', ')}
          </span>
          <span>
            Przed: {statsText(outcome.before)}. Po: {statsText(outcome.after)}.
          </span>
          {outcome.ending !== null && <span>Kariera kończy się tutaj.</span>}
          {outcome.chat.length > 0 && (
            <span>
              Czat:{' '}
              {outcome.chat
                .map(({ author, text }) => `${author}: ${text}`)
                .join(' / ')}
            </span>
          )}
          <span>{formatDateTime(item.createdAt)}</span>
        </Stack>
      }
      slotProps={{ secondary: { component: 'div' } }}
    />
  );
}

/** What the player did, week by week: the choices with the roll, the sponsors, the purchases. */
export function Timeline({ items }: { items: AdminCareerTimelineItem[] }) {
  if (items.length === 0) {
    return <Typography>Brak zapisanych decyzji gracza.</Typography>;
  }
  return (
    <Stack spacing={2}>
      {byWeek(items).map(([week, weekItems]) => (
        <Stack key={week} component="section" aria-label={`Tydzień ${week}`}>
          <Typography component="h3" variant="subtitle1">
            {`Tydzień ${week}`}
            <Typography component="span" variant="body2" sx={{ ml: 1 }}>
              {`${weekItems.length} ${plural(weekItems.length, 'zdarzenie', 'zdarzenia', 'zdarzeń')}`}
            </Typography>
          </Typography>
          <List dense disablePadding>
            {weekItems.map((item, index) => (
              <ListItem key={`${item.kind}-${index}`} disableGutters divider>
                <ItemText item={item} />
              </ListItem>
            ))}
          </List>
        </Stack>
      ))}
    </Stack>
  );
}
