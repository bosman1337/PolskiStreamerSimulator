import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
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
  ADMIN_ACCOUNTS_PATH,
  type AdminAccount,
  type AdminAccountList,
} from '@pss/shared';
import { useCallback, useState } from 'react';
import { AccountDialog } from '../accounts/AccountDialog';
import { useAuth } from '../auth/useAuth';
import { ConfirmDialog } from '../content/ConfirmDialog';
import { describeFailure } from '../errors';
import { ROLE_LABELS } from '../roles';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';

type Dialog =
  | { kind: 'create' }
  | { kind: 'reset'; account: AdminAccount }
  | { kind: 'remove'; account: AdminAccount };

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
}

/** What the list says about the state of an account, in words. */
function stateOf(account: AdminAccount): string {
  const states: string[] = [];
  if (account.mustChangePassword) states.push('czeka na zmianę hasła');
  if (account.lockedUntil !== null) {
    states.push(`zablokowane do ${formatDate(account.lockedUntil)}`);
  }
  return states.length === 0 ? 'aktywne' : states.join(', ');
}

/**
 * The admin accounts, for the superadmin only (docs/22-admin-accounts.md): the list, a new
 * account, a new first password and the removal of an account. A password is typed or
 * generated in the dialog and kept nowhere else.
 */
export function AdministratorsPage() {
  const { call } = useAuth();
  const load = useCallback(
    (signal: AbortSignal) =>
      call<AdminAccountList>(ADMIN_ACCOUNTS_PATH, { signal }),
    [call],
  );
  const { state, reload } = useAsync(load);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeProblem, setRemoveProblem] = useState<string | null>(null);

  const close = () => {
    setDialog(null);
    setRemoveProblem(null);
  };
  const saved = (message: string) => {
    close();
    setNotice(message);
    reload();
  };
  // A 404 on a reset or a removal: the account is gone, so the list is loaded again.
  const gone = () => saved('Tego konta już nie ma. Lista została odświeżona.');

  const remove = async (account: AdminAccount) => {
    setRemoving(true);
    setRemoveProblem(null);
    const result = await call<undefined>(
      `${ADMIN_ACCOUNTS_PATH}/${account.id}`,
      { method: 'DELETE' },
    );
    setRemoving(false);
    if (result.ok) {
      saved(`Konto „${account.login}” zostało usunięte.`);
    } else if (result.code === 'not_found') {
      gone();
    } else if (result.code === 'conflict') {
      setRemoveProblem('Konta superadmina nie można usunąć.');
    } else {
      setRemoveProblem(describeFailure(result));
    }
  };

  return (
    <Stack spacing={3}>
      <Typography component="h1" variant="h4">
        Administratorzy
      </Typography>
      {notice && (
        <Alert severity="success" role="status" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      <AsyncView state={state} onRetry={reload}>
        {({ items }) => (
          <Stack spacing={2}>
            <Button
              variant="contained"
              sx={{ alignSelf: 'flex-start' }}
              onClick={() => {
                setNotice(null);
                setDialog({ kind: 'create' });
              }}
            >
              Nowe konto
            </Button>
            <TableContainer component={Paper}>
              <Table size="small" aria-label="Konta administratorów">
                <TableHead>
                  <TableRow>
                    <TableCell component="th" scope="col">
                      Login
                    </TableCell>
                    <TableCell component="th" scope="col">
                      Rola
                    </TableCell>
                    <TableCell component="th" scope="col">
                      Stan
                    </TableCell>
                    <TableCell component="th" scope="col">
                      Utworzone
                    </TableCell>
                    <TableCell component="th" scope="col">
                      Akcje
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((account) => (
                    <TableRow key={account.id}>
                      <TableCell>{account.login}</TableCell>
                      <TableCell>{ROLE_LABELS[account.role]}</TableCell>
                      <TableCell>{stateOf(account)}</TableCell>
                      <TableCell>{formatDate(account.createdAt)}</TableCell>
                      <TableCell>
                        {account.role === 'admin' ? (
                          <>
                            <Button
                              size="small"
                              aria-label={`Nowe hasło dla ${account.login}`}
                              onClick={() => {
                                setNotice(null);
                                setDialog({ kind: 'reset', account });
                              }}
                            >
                              Nowe hasło
                            </Button>
                            <Button
                              size="small"
                              color="error"
                              aria-label={`Usuń konto ${account.login}`}
                              onClick={() => {
                                setNotice(null);
                                setRemoveProblem(null);
                                setDialog({ kind: 'remove', account });
                              }}
                            >
                              Usuń
                            </Button>
                          </>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        )}
      </AsyncView>
      {dialog?.kind === 'create' && (
        <AccountDialog
          onSaved={(account) =>
            saved(
              `Konto „${account.login}” zostało utworzone. Przekaż mu pierwsze hasło poza panelem: musi je zmienić przy pierwszym logowaniu.`,
            )
          }
          onGone={gone}
          onClose={close}
        />
      )}
      {dialog?.kind === 'reset' && (
        <AccountDialog
          resetFor={dialog.account}
          onSaved={(account) =>
            saved(
              `Nowe pierwsze hasło dla „${account.login}” jest ustawione, a administrator został wylogowany. Przekaż mu je poza panelem.`,
            )
          }
          onGone={gone}
          onClose={close}
        />
      )}
      {dialog?.kind === 'remove' && (
        <ConfirmDialog
          title={`Usunąć konto „${dialog.account.login}”?`}
          confirmLabel="Usuń konto"
          busy={removing}
          problem={removeProblem}
          onConfirm={() => void remove(dialog.account)}
          onCancel={close}
        >
          Administrator zostanie wylogowany od razu i nie wejdzie już do panelu.
          Tego nie można cofnąć. Zmiany, które zrobił, zostają w historii pod
          jego loginem, a sam login będzie znów wolny.
        </ConfirmDialog>
      )}
    </Stack>
  );
}
