import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SITUATION_LIMITS,
  ADMIN_SITUATIONS_PATH,
  RESULT_TIERS,
  type AdminSituation,
  type AdminSituationInput,
  type AdminSituationSummary,
  type AdminStatus,
} from '@pss/shared';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/useAuth';
import type { ContentFormProps } from '../content/ContentScreen';
import { FormDialog } from '../content/FormDialog';
import { RangeFields } from '../content/RangeFields';
import { saveProblem } from '../content/saveProblem';
import { statusOptions } from '../content/StatusesLoad';
import { useSaveItem } from '../content/useContentCalls';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';
import { ChoiceEditor } from './ChoiceEditor';
import { PlaceholderField } from './PlaceholderField';
import { SituationPreview } from './SituationPreview';
import { without } from './problems';
import {
  blankChoice,
  blankSituation,
  checkSituation,
  draftFromSituation,
  namedStatuses,
  type ChoiceDraft,
  type Problems,
  type SituationDraft,
} from './situationDraft';

const LIMITS = ADMIN_SITUATION_LIMITS;
const PLACEHOLDERS =
  'W tekście sytuacji, przyciskach i wynikach można używać zmiennych: {{nazwa}}, {{nazwa2}} i {{nazwa3}} (inne postacie), {{gracz}} (ksywka gracza) oraz {{gracz:a|b}} (forma zależna od płci gracza, np. {{gracz:zrobił|zrobiła}}).';

/** What the API says about a field, by its path; `*` stands for the number of a row. */
function serverTexts(): Record<string, string> {
  const effects = (at: string): [string, string][] => [
    [
      `${at}.text`,
      'Tekst wyniku jest nieprawidłowy: od 1 do 300 znaków, jedna linia, ze zmiennych tylko dozwolone.',
    ],
    [
      `${at}.effects`,
      'Lista efektów jest nieprawidłowa: najwyżej 10, a wybór bez rzutu potrzebuje efektu ujemnego.',
    ],
    [
      `${at}.effects.*`,
      'Ten efekt jest nieprawidłowy. Sprawdź liczby w tym wierszu.',
    ],
    [
      `${at}.effects.*.weeks`,
      `Liczba tygodni to liczba całkowita od 1 do ${ADMIN_SETTINGS_LIMITS.maxWeeks}.`,
    ],
    [
      `${at}.effects.*.statusId`,
      'Wybierz status, który istnieje i nie jest ukryty.',
    ],
    ...['kind', 'amount', 'percent', 'minimum', 'levels', 'item'].map(
      (field): [string, string] => [
        `${at}.effects.*.${field}`,
        'Ten efekt jest nieprawidłowy. Sprawdź liczby w tym wierszu.',
      ],
    ),
  ];
  return Object.fromEntries([
    [
      'title',
      'Tytuł jest nieprawidłowy: od 1 do 100 znaków, jedna linia, bez zmiennych w nawiasach.',
    ],
    [
      'text',
      'Treść jest nieprawidłowa: od 1 do 500 znaków, jedna linia, ze zmiennych tylko dozwolone.',
    ],
    [
      'sourceNote',
      'Notatka jest nieprawidłowa: do 500 znaków, jedna linia, bez zmiennych w nawiasach.',
    ],
    [
      'odklejka',
      'Zakres odklejki jest nieprawidłowy: liczby całkowite od 0 do 100, początek nie większy od końca.',
    ],
    [
      'weeks',
      `Zakres tygodni jest nieprawidłowy: liczby całkowite od 1 do ${ADMIN_SETTINGS_LIMITS.maxWeeks}, początek nie większy od końca.`,
    ],
    ['requiredStatusId', 'Wybierz status, który istnieje i nie jest ukryty.'],
    [
      'choices',
      'Sytuacja ma mieć 2 albo 3 wybory, a co najmniej jeden z nich ma być darmowy i bez wymagań.',
    ],
    ['choices.*', 'Ten wybór jest nieprawidłowy. Sprawdź jego pola.'],
    [
      'choices.*.id',
      'Ten wybór nie należy już do sytuacji. Zamknij formularz i otwórz sytuację od nowa.',
    ],
    [
      'choices.*.label',
      'Tekst przycisku jest nieprawidłowy: od 1 do 100 znaków, jedna linia, ze zmiennych tylko dozwolone.',
    ],
    ['choices.*.cost', `Koszt to liczba całkowita od 0 do ${LIMITS.maxCost}.`],
    [
      'choices.*.threshold',
      `Próg rzutu to liczba całkowita od 1 do ${ADMIN_SETTINGS_LIMITS.maxThreshold}.`,
    ],
    [
      'choices.*.requirements.odklejka',
      'Zakres odklejki wyboru jest nieprawidłowy: liczby całkowite od 0 do 100, początek nie większy od końca.',
    ],
    [
      'choices.*.requirements.statusId',
      'Wybierz status, który istnieje i nie jest ukryty.',
    ],
    ...effects('choices.*.outcome'),
    ...RESULT_TIERS.flatMap((tier) => effects(`choices.*.outcomes.${tier}`)),
  ]);
}

/** The paths of the form itself; what else the API names is not a field of this form. */
const KNOWN = [
  'title',
  'text',
  'sourceNote',
  'odklejka',
  'weeks',
  'requiredStatusId',
  'choices',
];

interface EditorProps {
  /** The id of the situation being changed; null saves a new one. */
  id: string | null;
  initial: SituationDraft;
  /** The statuses the form may name; hidden ones the situation already names stay. */
  statuses: readonly AdminStatus[];
  named: readonly string[];
  title: string;
  onSaved: () => void;
  onClose: () => void;
}

function SituationEditor({
  id,
  initial,
  statuses,
  named,
  title,
  onSaved,
  onClose,
}: EditorProps) {
  const [draft, setDraft] = useState(initial);
  const [problems, setProblems] = useState<Problems>({});
  const { save, saving, failure } = useSaveItem<
    AdminSituationInput,
    AdminSituation
  >(ADMIN_SITUATIONS_PATH);
  const options = useMemo(
    () => statusOptions(statuses, named),
    [statuses, named],
  );

  const server = useMemo(
    () =>
      failure
        ? saveProblem(failure, {
            fields: serverTexts(),
            conflict: 'Ta sytuacja jest w konflikcie z inną zmianą.',
          })
        : null,
    [failure],
  );
  const shown = useMemo(
    () => ({ ...server?.fields, ...problems }),
    [server, problems],
  );
  const loose = Object.keys(shown).some(
    (path) => !KNOWN.includes(path.split('.')[0] ?? ''),
  );

  const change = <K extends keyof SituationDraft>(
    key: K,
    value: SituationDraft[K],
  ) => {
    setDraft((now) => ({ ...now, [key]: value }));
    setProblems((now) => without(now, key));
  };

  const changeChoice = useCallback((index: number, next: ChoiceDraft) => {
    setDraft((now) => ({
      ...now,
      choices: now.choices.map((choice, at) => (at === index ? next : choice)),
    }));
    // A choice that was edited is checked again; so is the rule across the choices.
    setProblems((now) => without(now, `choices.${index}`, 'choices'));
  }, []);

  const removeChoice = useCallback((index: number) => {
    setDraft((now) => ({
      ...now,
      choices: now.choices.filter((_, at) => at !== index),
    }));
    setProblems((now) => without(now, 'choices'));
  }, []);

  const submit = async () => {
    const checked = checkSituation(draft);
    if ('problems' in checked) {
      setProblems(checked.problems);
      return;
    }
    setProblems({});
    if (await save(id, checked.input)) onSaved();
  };

  const formProblem =
    server?.form ??
    (Object.keys(problems).length > 0
      ? 'Formularz ma błędy. Popraw pola zaznaczone na czerwono.'
      : loose
        ? 'Serwer odrzucił część danych. Odśwież stronę i spróbuj ponownie.'
        : null);

  return (
    <FormDialog
      title={title}
      saving={saving}
      problem={formProblem}
      onSubmit={() => void submit()}
      onClose={onClose}
      maxWidth="lg"
    >
      <Alert severity="info">{PLACEHOLDERS}</Alert>
      <PlaceholderField
        label="Tytuł (tylko dla autorów)"
        value={draft.title}
        onChange={(value) => change('title', value)}
        problem={shown['title']}
        rule="none"
        max={LIMITS.titleMaxLength}
        required
      />
      <PlaceholderField
        label="Treść sytuacji"
        value={draft.text}
        onChange={(value) => change('text', value)}
        problem={shown['text']}
        rule="full"
        max={LIMITS.textMaxLength}
        required
      />
      <PlaceholderField
        label="Notatka o źródle (tylko dla autorów)"
        value={draft.sourceNote}
        onChange={(value) => change('sourceNote', value)}
        problem={shown['sourceNote']}
        rule="none"
        max={LIMITS.sourceNoteMaxLength}
      />
      <Stack direction="row" spacing={3} useFlexGap sx={{ flexWrap: 'wrap' }}>
        <FormControlLabel
          label="Włączona"
          control={
            <Switch
              checked={draft.enabled}
              onChange={(event) => change('enabled', event.target.checked)}
            />
          }
        />
        <FormControlLabel
          label="Priorytetowa (losowana przed zwykłymi)"
          control={
            <Switch
              checked={draft.priority}
              onChange={(event) => change('priority', event.target.checked)}
            />
          }
        />
      </Stack>
      <RangeFields
        label="Odklejka gracza"
        value={draft.odklejka}
        onChange={(value) => change('odklejka', value)}
        problem={shown['odklejka'] ?? null}
        help="Sytuacja wypada tylko graczowi, którego odklejka mieści się w tym zakresie."
      />
      <Stack spacing={1}>
        <FormControlLabel
          label="Tylko w wybranych tygodniach"
          control={
            <Switch
              checked={draft.weeksOn}
              onChange={(event) => change('weeksOn', event.target.checked)}
            />
          }
        />
        {draft.weeksOn && (
          <RangeFields
            label="Tygodnie"
            value={draft.weeks}
            onChange={(value) => change('weeks', value)}
            problem={shown['weeks'] ?? null}
            help={`Od 1 do ${ADMIN_SETTINGS_LIMITS.maxWeeks}; ${ADMIN_SETTINGS_LIMITS.maxWeeks} znaczy „do końca kariery”.`}
          />
        )}
      </Stack>
      <TextField
        select
        size="small"
        label="Wymagany status"
        value={draft.requiredStatusId}
        onChange={(event) => change('requiredStatusId', event.target.value)}
        error={shown['requiredStatusId'] !== undefined}
        helperText={
          shown['requiredStatusId'] ??
          'Sytuacja wypada tylko graczowi, który ma ten status.'
        }
        sx={{ maxWidth: 320 }}
      >
        <MenuItem value="">Brak</MenuItem>
        {options.map(({ id: statusId, name }) => (
          <MenuItem key={statusId} value={statusId}>
            {name}
          </MenuItem>
        ))}
      </TextField>
      <Typography component="h2" variant="h6">
        Wybory
      </Typography>
      {shown['choices'] && (
        <Typography color="error" role="alert">
          {shown['choices']}
        </Typography>
      )}
      {draft.choices.map((choice, index) => (
        <ChoiceEditor
          key={choice.key}
          choice={choice}
          index={index}
          problems={shown}
          statuses={options}
          onChange={changeChoice}
          onRemove={removeChoice}
          canRemove={draft.choices.length > LIMITS.minChoices}
        />
      ))}
      <Button
        variant="outlined"
        sx={{ alignSelf: 'flex-start' }}
        disabled={draft.choices.length >= LIMITS.maxChoices}
        onClick={() => change('choices', [...draft.choices, blankChoice()])}
      >
        {draft.choices.length >= LIMITS.maxChoices
          ? `Najwyżej ${LIMITS.maxChoices} wybory`
          : 'Dodaj wybór'}
      </Button>
      <SituationPreview draft={draft} statuses={options} />
    </FormDialog>
  );
}

/** A small window while the situation to edit is loaded, or when it could not be. */
function LoadingDialog({
  children,
  onClose,
}: {
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Wczytuję sytuację</DialogTitle>
      <DialogContent>{children}</DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Zamknij</Button>
      </DialogActions>
    </Dialog>
  );
}

function LoadedForm({
  summary,
  copy,
  statuses,
  onSaved,
  onClose,
}: {
  summary: AdminSituationSummary;
  copy: boolean;
  statuses: readonly AdminStatus[];
  onSaved: () => void;
  onClose: () => void;
}) {
  const { call } = useAuth();
  const load = useCallback(
    (signal: AbortSignal) =>
      call<AdminSituation>(`${ADMIN_SITUATIONS_PATH}/${summary.id}`, {
        signal,
      }),
    [call, summary.id],
  );
  const { state, reload } = useAsync(load);
  if (state.kind !== 'ready') {
    return (
      <LoadingDialog onClose={onClose}>
        <AsyncView state={state} onRetry={reload}>
          {() => null}
        </AsyncView>
      </LoadingDialog>
    );
  }
  const situation = state.data;
  return (
    <SituationEditor
      id={copy ? null : situation.id}
      initial={draftFromSituation(situation, !copy)}
      statuses={statuses}
      named={namedStatuses(situation)}
      title={copy ? 'Nowa sytuacja z kopii' : 'Edycja sytuacji'}
      onSaved={onSaved}
      onClose={onClose}
    />
  );
}

/** The window that adds, edits or copies a situation, with its choices and outcomes. */
export function SituationForm({
  item,
  copy = false,
  statuses,
  onSaved,
  onClose,
}: ContentFormProps<AdminSituationSummary> & {
  statuses: readonly AdminStatus[];
}) {
  const blank = useMemo(() => blankSituation(), []);
  if (item === null) {
    return (
      <SituationEditor
        id={null}
        initial={blank}
        statuses={statuses}
        named={[]}
        title="Nowa sytuacja"
        onSaved={() => onSaved()}
        onClose={onClose}
      />
    );
  }
  return (
    <LoadedForm
      summary={item}
      copy={copy}
      statuses={statuses}
      onSaved={() => onSaved()}
      onClose={onClose}
    />
  );
}
