import {
  ADMIN_SITUATIONS_PATH,
  type AdminSituationEnabledRequest,
  type AdminSituationSummary,
} from '@pss/shared';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import type { RowOutcome } from '../content/ContentScreen';
import { describeFailure } from '../errors';

/** Switches a situation on or off from the list, without opening it (`PUT …/enabled`). */
export function EnabledSwitch({
  item,
  outcome,
}: {
  item: Pick<AdminSituationSummary, 'id' | 'title' | 'enabled'>;
  outcome: RowOutcome;
}) {
  const { call } = useAuth();
  const [busy, setBusy] = useState(false);

  const change = async (enabled: boolean) => {
    setBusy(true);
    const body: AdminSituationEnabledRequest = { enabled };
    const result = await call(`${ADMIN_SITUATIONS_PATH}/${item.id}/enabled`, {
      method: 'PUT',
      body,
    });
    if (result.ok) {
      outcome.changed(
        enabled ? 'Sytuacja jest włączona.' : 'Sytuacja jest wyłączona.',
      );
    } else {
      setBusy(false);
      outcome.problem(describeFailure(result));
    }
  };

  return (
    <FormControlLabel
      label="Włączona"
      control={
        <Switch
          checked={item.enabled}
          disabled={busy}
          onChange={(event) => void change(event.target.checked)}
          slotProps={{ input: { 'aria-label': `Włączona: ${item.title}` } }}
        />
      }
    />
  );
}
