import type { AdminContentList } from '@pss/shared';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import { Link as RouterLink } from 'react-router';
import type { AsyncState } from '../ui/useAsync';
import { AsyncView } from '../ui/AsyncView';
import type { DashboardLists } from './useDashboardLists';

interface List<Item> {
  state: AsyncState<AdminContentList<Item>>;
  reload: () => void;
}

function CountCard<Item>({
  label,
  to,
  list,
  notes,
}: {
  label: string;
  to: string;
  list: List<Item>;
  /** What to say under the total, from the whole list. */
  notes?: (items: readonly Item[]) => ReactNode[];
}) {
  return (
    <Paper component="li" variant="outlined" sx={{ p: 2, listStyle: 'none' }}>
      <Stack spacing={0.5}>
        <Typography component="h3" variant="subtitle1">
          <Link component={RouterLink} to={to}>
            {label}
          </Link>
        </Typography>
        <AsyncView state={list.state} onRetry={list.reload}>
          {({ items }) => (
            <>
              <Typography component="p" variant="h4">
                {items.length}
              </Typography>
              {notes?.(items).map((note, index) => (
                <Typography key={index} variant="body2" color="text.secondary">
                  {note}
                </Typography>
              ))}
            </>
          )}
        </AsyncView>
      </Stack>
    </Paper>
  );
}

const hiddenNote = (items: readonly { hidden: boolean }[]) =>
  `w tym ukrytych: ${items.filter(({ hidden }) => hidden).length}`;

/**
 * How many items of each kind of content there are, hidden ones included (the lists hold
 * them), with the hidden ones counted apart where a kind can be hidden.
 */
export function ContentCounts({ lists }: { lists: DashboardLists }) {
  return (
    <Stack component="section" spacing={1.5} aria-labelledby="counts-title">
      <Typography component="h2" variant="h6" id="counts-title">
        Treści
      </Typography>
      <Box
        component="ul"
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: '1fr',
            sm: 'repeat(2, 1fr)',
            md: 'repeat(3, 1fr)',
          },
          m: 0,
          p: 0,
        }}
      >
        <CountCard
          label="Sytuacje"
          to="/sytuacje"
          list={lists.situations}
          notes={(items) => [
            hiddenNote(items),
            `wyłączonych: ${items.filter(({ enabled, hidden }) => !enabled && !hidden).length}`,
          ]}
        />
        <CountCard
          label="Statusy"
          to="/statusy"
          list={lists.statuses}
          notes={(items) => [hiddenNote(items)]}
        />
        <CountCard
          label="Sponsorzy"
          to="/sponsorzy"
          list={lists.sponsors}
          notes={(items) => [hiddenNote(items)]}
        />
        <CountCard
          label="Frazy do ksywek"
          to="/frazy-ksywek"
          list={lists.nicknamePhrases}
        />
        <CountCard
          label="Wiadomości czatu"
          to="/wiadomosci-czatu"
          list={lists.chatMessages}
        />
        <CountCard
          label="Zakazane słowa"
          to="/zakazane-slowa"
          list={lists.maskedWords}
        />
      </Box>
    </Stack>
  );
}
