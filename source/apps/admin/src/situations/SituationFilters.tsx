import type { AdminStatus } from '@pss/shared';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { odklejkaFilterProblem, type SituationFilter } from './filters';

interface SituationFiltersProps {
  filter: SituationFilter;
  onChange: (filter: SituationFilter) => void;
  statuses: readonly AdminStatus[];
}

/** The fields that narrow the list of situations: switched on or off, status, odklejka. */
export function SituationFilters({
  filter,
  onChange,
  statuses,
}: SituationFiltersProps) {
  const problem = odklejkaFilterProblem(filter.odklejka);
  return (
    <Stack
      component="fieldset"
      direction="row"
      spacing={2}
      useFlexGap
      sx={{ border: 0, p: 0, m: 0, flexWrap: 'wrap' }}
    >
      <legend>Filtry listy</legend>
      <TextField
        select
        size="small"
        label="Włączenie"
        value={filter.enabled}
        onChange={(event) =>
          onChange({
            ...filter,
            enabled: event.target.value as SituationFilter['enabled'],
          })
        }
        sx={{ minWidth: 180 }}
      >
        <MenuItem value="all">Wszystkie</MenuItem>
        <MenuItem value="on">Tylko włączone</MenuItem>
        <MenuItem value="off">Tylko wyłączone</MenuItem>
      </TextField>
      <TextField
        select
        size="small"
        label="Wymagany status"
        value={filter.status}
        onChange={(event) =>
          onChange({ ...filter, status: event.target.value })
        }
        sx={{ minWidth: 220 }}
      >
        <MenuItem value="all">Wszystkie</MenuItem>
        <MenuItem value="none">Bez wymaganego statusu</MenuItem>
        {statuses.map(({ id, name, hidden }) => (
          <MenuItem key={id} value={id}>
            {hidden ? `${name} (ukryty)` : name}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        size="small"
        label="Odklejka gracza"
        value={filter.odklejka}
        onChange={(event) =>
          onChange({ ...filter, odklejka: event.target.value })
        }
        error={problem !== null}
        helperText={
          problem ?? 'Pokaż sytuacje, które wypadną przy tej odklejce.'
        }
        slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        sx={{ width: 260 }}
      />
    </Stack>
  );
}
