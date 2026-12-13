import { ADMIN_RANKING_PATH, type AdminRankingEntry } from '@pss/shared';
import { useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { describeFailure } from '../errors';

interface ModerationOptions {
  /**
   * A removal or a restore went through; the screen says so and loads its data again.
   * `removed` is whether the entry is removed now; `entry` is the row it was done on.
   */
  onChanged: (
    message: string,
    removed: boolean,
    entry: AdminRankingEntry,
  ) => void;
  /** 404: the entry, or its whole table, is gone. */
  onGone: () => void;
}

/**
 * The removal and the restore of a ranking entry, for the list and for the page of an entry.
 * A removal asks first (`removing` is the entry being asked about); a restore does not.
 */
export function useModeration({ onChanged, onGone }: ModerationOptions) {
  const { call } = useAuth();
  const [removing, setRemoving] = useState<AdminRankingEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogProblem, setDialogProblem] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const askRemove = (entry: AdminRankingEntry) => {
    setProblem(null);
    setDialogProblem(null);
    setRemoving(entry);
  };
  const cancel = () => setRemoving(null);

  const gone = () => {
    setRemoving(null);
    onGone();
  };

  const remove = async (entry: AdminRankingEntry) => {
    setBusy(true);
    setDialogProblem(null);
    const result = await call<undefined>(`${ADMIN_RANKING_PATH}/${entry.id}`, {
      method: 'DELETE',
    });
    setBusy(false);
    if (result.ok) {
      setRemoving(null);
      onChanged(
        `Wpis „${entry.nick}” został usunięty z rankingu. Można go przywrócić.`,
        true,
        entry,
      );
    } else if (result.code === 'not_found') {
      gone();
    } else {
      setDialogProblem(describeFailure(result));
    }
  };

  const restore = async (entry: AdminRankingEntry) => {
    setBusy(true);
    setProblem(null);
    const result = await call<AdminRankingEntry>(
      `${ADMIN_RANKING_PATH}/${entry.id}/restore`,
      { method: 'POST' },
    );
    setBusy(false);
    if (result.ok) {
      onChanged(`Wpis „${entry.nick}” wrócił do rankingu.`, false, entry);
    } else if (result.code === 'not_found') {
      gone();
    } else {
      setProblem(describeFailure(result));
    }
  };

  return {
    removing,
    busy,
    dialogProblem,
    problem,
    askRemove,
    cancel,
    remove,
    restore,
  };
}

export type Moderation = ReturnType<typeof useModeration>;
