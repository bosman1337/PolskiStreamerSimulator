import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import {
  ADMIN_RANKING_LIMITS,
  ADMIN_RANKING_SORTS,
  ADMIN_RANKING_STATES,
  type AdminRankingSort,
  type AdminRankingState,
} from '@pss/shared';
import { useState, type FormEvent } from 'react';
import { SORT_LABELS, STATE_LABELS } from './labels';

export interface RankingFilters {
  /** The settings version of the table; the current one when absent. */
  settingsVersion?: number;
  nick: string;
  state: AdminRankingState;
  sort: AdminRankingSort;
}

interface RankingControlsProps {
  filters: RankingFilters;
  /** The versions with entries, the current one first (`AdminRankingPage.versions`). */
  versions: number[];
  /** The version the page shows. */
  shownVersion: number;
  onChange: (filters: RankingFilters) => void;
}

/** What the moderator picks: the table, the search for a nick, the state and the order. */
export function RankingControls({
  filters,
  versions,
  shownVersion,
  onChange,
}: RankingControlsProps) {
  const [nick, setNick] = useState(filters.nick);

  const search = (event: FormEvent) => {
    event.preventDefault();
    onChange({ ...filters, nick: nick.trim() });
  };

  return (
    <Stack
      direction="row"
      spacing={2}
      useFlexGap
      sx={{ flexWrap: 'wrap', alignItems: 'flex-start' }}
    >
      <TextField
        select
        size="small"
        label="Tabela"
        value={shownVersion}
        sx={{ minWidth: 240 }}
        onChange={(event) => {
          const version = Number(event.target.value);
          onChange({
            ...filters,
            ...(version === versions[0]
              ? { settingsVersion: undefined }
              : { settingsVersion: version }),
          });
        }}
      >
        {versions.map((version, index) => (
          <MenuItem key={version} value={version}>
            {index === 0
              ? `Aktualna, wersja ustawień ${version}`
              : `Archiwum, wersja ustawień ${version}`}
          </MenuItem>
        ))}
      </TextField>
      <Stack
        component="form"
        direction="row"
        spacing={1}
        noValidate
        role="search"
        aria-label="Szukanie po nicku"
        onSubmit={search}
      >
        <TextField
          size="small"
          label="Szukaj nicku"
          value={nick}
          onChange={(event) => setNick(event.target.value)}
          slotProps={{
            htmlInput: { maxLength: ADMIN_RANKING_LIMITS.nickSearchMaxLength },
          }}
        />
        <Button type="submit" variant="outlined">
          Szukaj
        </Button>
      </Stack>
      <TextField
        select
        size="small"
        label="Stan"
        value={filters.state}
        sx={{ minWidth: 140 }}
        onChange={(event) =>
          onChange({
            ...filters,
            state: event.target.value as AdminRankingState,
          })
        }
      >
        {ADMIN_RANKING_STATES.map((state) => (
          <MenuItem key={state} value={state}>
            {STATE_LABELS[state]}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        select
        size="small"
        label="Kolejność"
        value={filters.sort}
        sx={{ minWidth: 160 }}
        onChange={(event) =>
          onChange({
            ...filters,
            sort: event.target.value as AdminRankingSort,
          })
        }
      >
        {ADMIN_RANKING_SORTS.map((sort) => (
          <MenuItem key={sort} value={sort}>
            {SORT_LABELS[sort]}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );
}
