import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  formsProblem,
  formsToken,
  insertText,
  placeholdersFor,
  type PlaceholderInfo,
  type PlaceholderRule,
} from './placeholders';

interface PlaceholderInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error: boolean;
  helperText: ReactNode;
  /** Which variables the field takes; with none there is no palette. */
  rule: PlaceholderRule;
  required?: boolean;
}

interface FormsDialogProps {
  onInsert: (token: string) => void;
  onCancel: () => void;
}

/** The two forms of a variable that depends on the player's gender. */
function FormsDialog({ onInsert, onCancel }: FormsDialogProps) {
  const [male, setMale] = useState('');
  const [female, setFemale] = useState('');
  const [shown, setShown] = useState<string | null>(null);
  const titleId = useId();

  const confirm = () => {
    const problem = formsProblem(male, female);
    if (problem) setShown(problem);
    else onInsert(formsToken(male, female));
  };
  // Not a <form>: this window sits inside the form of an editor, and a submit would
  // reach that one through the React tree.
  const enter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    confirm();
  };

  return (
    <Dialog
      open
      onClose={onCancel}
      fullWidth
      maxWidth="xs"
      aria-labelledby={titleId}
      disableRestoreFocus
    >
      <DialogTitle id={titleId}>Forma zależna od płci gracza</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }} onKeyDown={enter}>
          <DialogContentText>
            Wpisz końcówkę albo słowo w obu formach. Gracz zobaczy tę, która
            pasuje do jego płci. Jedna z form może zostać pusta.
          </DialogContentText>
          <TextField
            label="Forma męska"
            value={male}
            onChange={(event) => setMale(event.target.value)}
            helperText="Na przykład „eś” albo „gotowy”."
            // eslint-disable-next-line jsx-a11y/no-autofocus -- a window opens on its first field
            autoFocus
          />
          <TextField
            label="Forma żeńska"
            value={female}
            onChange={(event) => setFemale(event.target.value)}
            helperText="Na przykład „aś” albo „gotowa”."
          />
          {shown && (
            <DialogContentText role="alert" color="error">
              {shown}
            </DialogContentText>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>Anuluj</Button>
        <Button variant="contained" onClick={confirm}>
          Wstaw
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * A one-line text field that takes variables ({{…}}) from a palette: the button on its
 * right opens the list, and the variable lands where the cursor was. The gender form
 * first asks for its two forms. Nothing has to be typed with braces, so there is
 * nothing to misspell.
 */
export function PlaceholderInput({
  label,
  value,
  onChange,
  error,
  helperText,
  rule,
  required = false,
}: PlaceholderInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  /** Where the cursor was when the palette opened, and where it goes after an insert. */
  const selection = useRef({ start: 0, end: 0 });
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [asking, setAsking] = useState(false);
  /** Where the cursor goes once the new text is drawn; null when nothing is waiting. */
  const nextCaret = useRef<number | null>(null);
  const available = placeholdersFor(rule);

  // After the new text is drawn the cursor goes behind the insert, and the field has
  // the focus again so that the author can go on typing.
  useEffect(() => {
    if (nextCaret.current === null) return;
    inputRef.current?.focus();
    inputRef.current?.setSelectionRange(nextCaret.current, nextCaret.current);
    nextCaret.current = null;
  });

  const open = (event: React.MouseEvent<HTMLElement>) => {
    const input = inputRef.current;
    selection.current = {
      start: input?.selectionStart ?? value.length,
      end: input?.selectionEnd ?? value.length,
    };
    setAnchor(event.currentTarget);
  };

  const insert = (token: string) => {
    const { start, end } = selection.current;
    const next = insertText(value, start, end, token);
    onChange(next.text);
    nextCaret.current = next.caret;
    setAsking(false);
    setAnchor(null);
  };

  const choose = (info: PlaceholderInfo) => {
    if (info.forms) {
      setAnchor(null);
      setAsking(true);
    } else {
      insert(info.token);
    }
  };

  const cancelAsking = () => {
    nextCaret.current = selection.current.start;
    setAsking(false);
  };

  return (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start' }}>
        <TextField
          size="small"
          label={label}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          error={error}
          helperText={helperText}
          required={required}
          fullWidth
          inputRef={inputRef}
        />
        {available.length > 0 && (
          <Button
            size="small"
            variant="outlined"
            aria-haspopup="menu"
            aria-expanded={anchor !== null}
            aria-label={`Wstaw zmienną do: ${label}`}
            onClick={open}
            sx={{ whiteSpace: 'nowrap', minWidth: 'auto', mt: '2px' }}
          >
            Zmienna
          </Button>
        )}
      </Stack>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        disableRestoreFocus
        slotProps={{
          list: { 'aria-label': `Zmienne do wstawienia: ${label}` },
        }}
      >
        {available.map((info) => (
          <MenuItem key={info.token} onClick={() => choose(info)}>
            <ListItemText
              primary={info.forms ? '{{gracz:…|…}}' : info.token}
              secondary={info.name}
              slotProps={{ primary: { sx: { fontFamily: 'monospace' } } }}
            />
          </MenuItem>
        ))}
      </Menu>
      {asking && <FormsDialog onInsert={insert} onCancel={cancelAsking} />}
    </>
  );
}
