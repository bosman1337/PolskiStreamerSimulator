import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { describeFailure } from '../errors';
import { AsyncView } from '../ui/AsyncView';
import { ConfirmDialog } from './ConfirmDialog';
import { useContentList, useItemAction } from './useContentCalls';

/** A sentence after a change; a warning when the change went through but needs a look. */
export interface Notice {
  text: string;
  severity: 'success' | 'warning' | 'error';
}

/** What every content item has for the screen: the id, and who made the last change. */
export interface ContentItem {
  id: string;
  /**
   * The login of the admin who changed it last; null before the author was kept. Absent on
   * content whose API does not tell yet (the screen then leaves the column out).
   */
  updatedByLogin?: string | null;
}

/** What a row action may tell the screen after it ran: the list is loaded again. */
export interface RowOutcome {
  changed: (text: string) => void;
  problem: (text: string) => void;
  /** Opens the form with this row as the start of a new item. */
  copy: () => void;
}

export interface ContentColumn<Item> {
  header: string;
  render: (item: Item) => ReactNode;
}

/** What a form needs from the screen that opened it. */
export interface ContentFormProps<Item> {
  /** The item being edited; null when a new one is added. */
  item: Item | null;
  /** The form starts from `item` but adds a new item (a duplicate). */
  copy?: boolean;
  /** The API accepted the item: the screen reloads the list and closes the form. */
  onSaved: (notice?: Notice) => void;
  onClose: () => void;
}

export interface ContentScreenProps<Item extends ContentItem> {
  /** The heading of the screen. */
  title: string;
  intro?: ReactNode;
  /** The collection of the API, e.g. `/api/admin/masked-words`. */
  path: string;
  addLabel: string;
  searchLabel: string;
  emptyText: string;
  columns: readonly ContentColumn<Item>[];
  /** Names an item for a button or a question: `frazę „Kabanos”`. */
  describe: (item: Item) => string;
  /** What the search looks at. */
  searchText: (item: Item) => string;
  /** The question before removing, and what to say when the API refuses (409). */
  remove: { question: (item: Item) => string; refused: string };
  /**
   * For content that is hidden instead of removed (statuses, sponsors): "Usuń" becomes
   * "Ukryj", hidden items are left out until the switch is on, and they can be restored.
   */
  hiding?: {
    isHidden: (item: Item) => boolean;
    restoreRefused: string;
    /** The words of the "Stan" column; the default is "Ukryty" and "Aktywny". */
    stateLabels?: { hidden: string; shown: string };
  };
  /** Leave the "Zmienił" column out for content whose API does not tell who changed it. */
  author?: boolean;
  /** Filters above the table (their controls) and what they keep; applied before the search. */
  filters?: { controls: ReactNode; keep: (item: Item) => boolean };
  /** Something above the filters that looks at the whole list, e.g. the coverage of situations. */
  above?: (items: Item[]) => ReactNode;
  /** More buttons or switches in the "Akcje" column of a row. */
  rowActions?: (item: Item, outcome: RowOutcome) => ReactNode;
  /** The form of "add" and "edit"; without one the screen only lists and acts on rows. */
  renderForm?: (props: ContentFormProps<Item>) => ReactNode;
}

type Editing<Item> =
  { kind: 'closed' } | { kind: 'form'; item: Item | null; copy: boolean };

/**
 * The one screen every kind of content shares: a searchable table with add, edit and
 * remove, each form in its own window. A kind brings its columns and its form; loading,
 * errors, the empty list, the confirmation and the notices are done here.
 */
export function ContentScreen<Item extends ContentItem>(
  props: ContentScreenProps<Item>,
) {
  const { title, intro, path } = props;
  const { state, reload } = useContentList<Item>(path);
  const [editing, setEditing] = useState<Editing<Item>>({ kind: 'closed' });
  const [notice, setNotice] = useState<Notice | null>(null);
  // After a change the button that opened the window is gone (the list is loaded again),
  // so the focus goes to the heading: the keyboard keeps its place on the screen.
  const heading = useRef<HTMLHeadingElement>(null);
  const [changes, setChanges] = useState(0);
  useEffect(() => {
    if (changes > 0) heading.current?.focus();
  }, [changes]);

  return (
    <Stack spacing={2}>
      <Typography component="h1" variant="h4" ref={heading} tabIndex={-1}>
        {title}
      </Typography>
      {intro && <Typography>{intro}</Typography>}
      <AsyncView state={state} onRetry={reload}>
        {({ items }) => (
          <>
            {props.renderForm && (
              <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Button
                  variant="contained"
                  onClick={() => {
                    setNotice(null);
                    setEditing({ kind: 'form', item: null, copy: false });
                  }}
                >
                  {props.addLabel}
                </Button>
              </Stack>
            )}
            {notice && (
              <Alert severity={notice.severity} role="status">
                {notice.text}
              </Alert>
            )}
            {props.above?.(items)}
            <ContentTable
              {...props}
              items={items}
              onEdit={(item, copy) => {
                setNotice(null);
                setEditing({ kind: 'form', item, copy });
              }}
              onChanged={(text) => {
                setNotice({ text, severity: 'success' });
                setChanges((count) => count + 1);
                reload();
              }}
              onProblem={(text) => setNotice({ text, severity: 'error' })}
            />
          </>
        )}
      </AsyncView>
      {editing.kind === 'form' &&
        props.renderForm?.({
          item: editing.item,
          copy: editing.copy,
          onSaved: (saved) => {
            setNotice(saved ?? { text: 'Zapisano.', severity: 'success' });
            setEditing({ kind: 'closed' });
            setChanges((count) => count + 1);
            reload();
          },
          onClose: () => setEditing({ kind: 'closed' }),
        })}
    </Stack>
  );
}

function ContentTable<Item extends ContentItem>({
  items,
  title,
  path,
  columns,
  describe,
  searchText,
  searchLabel,
  emptyText,
  remove,
  hiding,
  author = true,
  filters,
  rowActions,
  renderForm,
  onEdit,
  onChanged,
  onProblem,
}: ContentScreenProps<Item> & {
  items: Item[];
  onEdit: (item: Item, copy: boolean) => void;
  onChanged: (notice: string) => void;
  onProblem: (notice: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [removing, setRemoving] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [restoring, setRestoring] = useState<string | null>(null);
  const act = useItemAction(path);

  const hiddenCount = hiding ? items.filter(hiding.isHidden).length : 0;
  const visible =
    hiding && !showHidden
      ? items.filter((item) => !hiding.isHidden(item))
      : items;
  const listed = filters ? visible.filter(filters.keep) : visible;
  const needle = query.trim().toLocaleLowerCase('pl');
  const shown =
    needle === ''
      ? listed
      : listed.filter((item) =>
          searchText(item).toLocaleLowerCase('pl').includes(needle),
        );
  const verb = hiding ? 'Ukryj' : 'Usuń';
  const states = hiding?.stateLabels ?? { hidden: 'Ukryty', shown: 'Aktywny' };

  const confirmRemoval = async (item: Item) => {
    setBusy(true);
    setProblem(null);
    const result = await act(item.id, 'delete');
    if (result === null) return;
    setBusy(false);
    if (result.ok) {
      setRemoving(null);
      onChanged(hiding ? 'Ukryto.' : 'Usunięto.');
    } else {
      setProblem(
        result.code === 'conflict' ? remove.refused : describeFailure(result),
      );
    }
  };

  const restore = async (item: Item) => {
    setRestoring(item.id);
    const result = await act(item.id, 'restore');
    setRestoring(null);
    if (result === null) return;
    if (result.ok) onChanged('Przywrócono.');
    else {
      onProblem(
        result.code === 'conflict'
          ? (hiding?.restoreRefused ?? describeFailure(result))
          : describeFailure(result),
      );
    }
  };

  return (
    <>
      {filters?.controls}
      <TextField
        type="search"
        label={searchLabel}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        size="small"
        sx={{ maxWidth: 360 }}
      />
      {hiding && hiddenCount > 0 && (
        <FormControlLabel
          control={
            <Switch
              checked={showHidden}
              onChange={(event) => setShowHidden(event.target.checked)}
            />
          }
          label={`Pokaż ukryte (${hiddenCount})`}
        />
      )}
      <Typography variant="body2" role="status">
        {needle === ''
          ? `Razem: ${listed.length}`
          : `Pasuje ${shown.length} z ${listed.length}`}
      </Typography>
      {items.length === 0 ? (
        <Alert severity="info">{emptyText}</Alert>
      ) : (
        listed.length > 0 && (
          <TableContainer component={Paper}>
            <Table size="small" aria-label={title}>
              <TableHead>
                <TableRow>
                  {columns.map(({ header }) => (
                    <TableCell key={header} component="th" scope="col">
                      {header}
                    </TableCell>
                  ))}
                  {author && (
                    <TableCell component="th" scope="col">
                      Zmienił
                    </TableCell>
                  )}
                  {hiding && (
                    <TableCell component="th" scope="col">
                      Stan
                    </TableCell>
                  )}
                  <TableCell component="th" scope="col">
                    Akcje
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((item) => (
                  <TableRow key={item.id}>
                    {columns.map(({ header, render }) => (
                      <TableCell key={header}>{render(item)}</TableCell>
                    ))}
                    {author && <TableCell>{item.updatedByLogin}</TableCell>}
                    {hiding && (
                      <TableCell>
                        {hiding.isHidden(item) ? states.hidden : states.shown}
                      </TableCell>
                    )}
                    <TableCell>
                      {renderForm && (
                        <Button
                          size="small"
                          aria-label={`Edytuj ${describe(item)}`}
                          onClick={() => onEdit(item, false)}
                        >
                          Edytuj
                        </Button>
                      )}
                      {rowActions?.(item, {
                        changed: onChanged,
                        problem: onProblem,
                        copy: () => onEdit(item, true),
                      })}
                      {hiding?.isHidden(item) ? (
                        <Button
                          size="small"
                          aria-label={`Przywróć ${describe(item)}`}
                          disabled={restoring !== null}
                          onClick={() => void restore(item)}
                        >
                          Przywróć
                        </Button>
                      ) : (
                        <Button
                          size="small"
                          color="error"
                          aria-label={`${verb} ${describe(item)}`}
                          onClick={() => {
                            setProblem(null);
                            setRemoving(item);
                          }}
                        >
                          {verb}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )
      )}
      {items.length > 0 && visible.length === 0 && (
        <Alert severity="info">
          Wszystkie pozycje są ukryte. Włącz „Pokaż ukryte”, żeby je zobaczyć.
        </Alert>
      )}
      {visible.length > 0 && listed.length === 0 && (
        <Alert severity="info">
          Żadna pozycja nie spełnia wybranych filtrów.
        </Alert>
      )}
      {listed.length > 0 && shown.length === 0 && (
        <Alert severity="info">Nic nie pasuje do wyszukiwania.</Alert>
      )}
      {removing && (
        <ConfirmDialog
          title={hiding ? 'Ukryć?' : 'Usunąć?'}
          confirmLabel={verb}
          busy={busy}
          problem={problem}
          onConfirm={() => void confirmRemoval(removing)}
          onCancel={() => setRemoving(null)}
        >
          {remove.question(removing)}
        </ConfirmDialog>
      )}
    </>
  );
}
