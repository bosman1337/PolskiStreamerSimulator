import { ConfirmDialog } from '../content/ConfirmDialog';
import type { Moderation } from './useModeration';

/** The question before a removal; renders nothing while none is asked. */
export function RemoveEntryDialog({ moderation }: { moderation: Moderation }) {
  const { removing, busy, dialogProblem, cancel, remove } = moderation;
  if (removing === null) return null;
  return (
    <ConfirmDialog
      title={`Usunąć wpis „${removing.nick}” z rankingu?`}
      confirmLabel="Usuń wpis"
      busy={busy}
      problem={dialogProblem}
      onConfirm={() => void remove(removing)}
      onCancel={cancel}
    >
      Wpis zniknie z tabeli rankingu, a wpisy za nim awansują o jedno miejsce.
      Kariera i jej dziennik zostają, a wpis można później przywrócić. Gracz
      zobaczy w podsumowaniu, że wpis usunięto.
    </ConfirmDialog>
  );
}
