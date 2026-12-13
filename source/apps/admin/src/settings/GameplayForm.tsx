import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SETTINGS_PATHS,
  EQUIPMENT_ITEMS,
  type ApiFailure,
  type GameplaySettings,
  type GameplaySettingsVersion,
  type SaveGameplaySettingsRequest,
} from '@pss/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/useAuth';
import { ITEM_LABELS } from '../content/effects';
import { saveProblem } from '../content/saveProblem';
import {
  blankStartingPoint,
  checkGameplay,
  INT4_MAX,
  levelCount,
  MAX_LEVEL_SPEC,
  SIMPLE_GROUPS,
  SIMPLE_SPECS,
  toForm,
  WEIGHT_KEYS,
  WEIGHT_LABELS,
  type GameplayForm,
  type Problems,
  type StartingPointForm,
} from './gameplayChecks';
import { FieldGroup, NumberField, SpecField } from './fields';

/** How a save ended, for the screen that holds the form. */
export type SaveOutcome =
  | { kind: 'created'; version: number }
  | { kind: 'unchanged'; version: number }
  | { kind: 'conflict' };

interface GameplayFormProps {
  /** The version the form was filled from: what the API compares with. */
  basedOnVersion: number;
  /** What the fields start with: the current version, or an older one picked from the list. */
  initial: GameplaySettings;
  /** Set when the fields hold an older version; the form says so and takes the focus. */
  restoredFrom: number | null;
  onSaved: (outcome: SaveOutcome) => void;
}

const SERVER_TEXTS = {
  fields: {
    bankruptcyLimit:
      'Limit bankructwa musi być wyższy niż najniższa kasa w grze i nie wyższy niż pieniądze każdego punktu startu.',
    scoreWeights: `Przy tych wagach najwyższy możliwy wynik jest większy niż ${INT4_MAX.toLocaleString('pl-PL')}, a tyle mieści baza. Zmniejsz którąś wagę, długość kariery albo mnożnik wyniku.`,
    'equipment.maxLevel': `Najwyższy poziom sprzętu to liczba od 1 do ${ADMIN_SETTINGS_LIMITS.maxEquipmentLevel}.`,
    'equipment.upgradePrices':
      'Cen przejścia ma być o jedną mniej niż poziomów sprzętu: po jednej na każdy poziom ponad pierwszy.',
    'equipment.rollModifiers':
      'Modyfikatorów rzutu ma być tyle, ile poziomów sprzętu: po jednym na poziom.',
    ...Object.fromEntries(
      EQUIPMENT_ITEMS.map((item) => [
        `startingPoints.*.equipment.${item}`,
        'Poziom sprzętu w punkcie startu jest wyższy niż najwyższy poziom ustawiony wyżej.',
      ]),
    ),
    'startingPoints.*.id':
      'Identyfikator jest nieprawidłowy albo powtarza się w innym punkcie startu.',
    'startingPoints.*.name':
      'Nazwa jest nieprawidłowa albo powtarza się w innym punkcie startu.',
  },
  conflict:
    'Ktoś zapisał w międzyczasie nowszą wersję. Wczytano ją do formularza.',
};

/**
 * The API reports a path from the body of the request (`settings.equipment.maxLevel`),
 * the form knows the path inside the settings (`equipment.maxLevel`).
 */
function insideSettings(failure: ApiFailure): ApiFailure {
  if (!failure.details) return failure;
  return {
    ...failure,
    details: failure.details.map((detail) => ({
      ...detail,
      path: detail.path.replace(/^settings\./, ''),
    })),
  };
}

/** Every path the form has a field for, so a problem of any other path is still shown. */
function fieldPaths(form: GameplayForm): Set<string> {
  const paths = new Set<string>([
    'equipment.maxLevel',
    'startingPoints',
    'scoreWeights',
    ...Object.keys(form.numbers),
    ...WEIGHT_KEYS.map((key) => `scoreWeights.${key}`),
  ]);
  const levels = levelCount(form.maxLevel) ?? 0;
  for (let index = 0; index < levels; index += 1) {
    if (index < levels - 1) paths.add(`equipment.upgradePrices.${index}`);
    paths.add(`equipment.rollModifiers.${index}`);
  }
  form.startingPoints.forEach((_, index) => {
    for (const field of [
      'id',
      'name',
      'money',
      'subscriptions',
      'scoreMultiplierPercent',
      ...EQUIPMENT_ITEMS.map((item) => `equipment.${item}`),
    ]) {
      paths.add(`startingPoints.${index}.${field}`);
    }
  });
  return paths;
}

/** The gameplay settings as a form: every field is a text, checked as the API checks. */
export function GameplayForm({
  basedOnVersion,
  initial,
  restoredFrom,
  onSaved,
}: GameplayFormProps) {
  const { call } = useAuth();
  const [form, setForm] = useState<GameplayForm>(() => toForm(initial));
  const [problems, setProblems] = useState<Problems>({});
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A second Enter before the state shows "saving" must not send a second POST.
  const busy = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (restoredFrom !== null) title.current?.focus();
  }, [restoredFrom]);

  /** Changes the form, and forgets the sentences of the fields that were touched. */
  const edit = (
    paths: string[],
    update: (form: GameplayForm) => GameplayForm,
  ) => {
    setForm(update);
    setProblems((old) =>
      Object.fromEntries(
        Object.entries(old).filter(([path]) => !paths.includes(path)),
      ),
    );
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const checked = checkGameplay(form);
    if ('problems' in checked) {
      setProblems(checked.problems);
      setFormProblem(null);
      return;
    }
    busy.current = true;
    setSaving(true);
    setProblems({});
    setFormProblem(null);
    const body: SaveGameplaySettingsRequest = {
      basedOnVersion,
      settings: checked.settings,
    };
    const result = await call<GameplaySettingsVersion>(
      ADMIN_SETTINGS_PATHS.gameplay,
      { method: 'POST', body },
    );
    busy.current = false;
    setSaving(false);
    if (result.ok) {
      onSaved({
        kind: result.status === 201 ? 'created' : 'unchanged',
        version: result.data.version,
      });
    } else if (result.code === 'conflict') {
      onSaved({ kind: 'conflict' });
    } else {
      const problem = saveProblem(insideSettings(result), SERVER_TEXTS);
      setProblems(problem.fields);
      setFormProblem(problem.form);
    }
  };

  const levels = levelCount(form.maxLevel);
  const known = fieldPaths(form);
  const loose = [
    ...new Set(
      Object.entries(problems)
        .filter(([path]) => !known.has(path))
        .map(([, text]) => text),
    ),
  ];
  const count = Object.keys(problems).length;

  const setNumber = (key: keyof GameplayForm['numbers'], value: string) =>
    edit([key], (old) => ({
      ...old,
      numbers: { ...old.numbers, [key]: value },
    }));
  const setPoint = (
    index: number,
    path: string,
    update: (point: StartingPointForm) => StartingPointForm,
  ) =>
    edit([`startingPoints.${index}.${path}`, 'bankruptcyLimit'], (old) => ({
      ...old,
      startingPoints: old.startingPoints.map((point, at) =>
        at === index ? update(point) : point,
      ),
    }));
  const setList = (
    list: 'upgradePrices' | 'rollModifiers',
    index: number,
    value: string,
  ) =>
    edit([`equipment.${list}.${index}`], (old) => {
      const next = [...old[list]];
      next[index] = value;
      return { ...old, [list]: next };
    });

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Stack spacing={4}>
        <Stack spacing={1}>
          <Typography component="h2" variant="h5" tabIndex={-1} ref={title}>
            Ustawienia rozgrywki
          </Typography>
          {restoredFrom !== null && (
            <Alert severity="info">
              W formularzu są ustawienia z wersji {restoredFrom}. Zapis zrobi z
              nich nową wersję; żadna istniejąca nie zmienia się.
            </Alert>
          )}
          {formProblem && <Alert severity="error">{formProblem}</Alert>}
          {count > 0 && (
            <Alert severity="error" role="alert">
              {count === 1
                ? 'Jedno pole wymaga poprawy.'
                : `Pola do poprawy: ${count}.`}{' '}
              Ustawienia nie zostały zapisane.
              {loose.map((text) => (
                <div key={text}>{text}</div>
              ))}
            </Alert>
          )}
        </Stack>

        {SIMPLE_GROUPS.map(({ title: groupTitle, keys }) => (
          <FieldGroup key={groupTitle} title={groupTitle}>
            {keys.map((key) => (
              <SpecField
                key={key}
                spec={SIMPLE_SPECS[key]}
                value={form.numbers[key]}
                onChange={(value) => setNumber(key, value)}
                problem={problems[key]}
              />
            ))}
          </FieldGroup>
        ))}

        <FieldGroup
          title="Sprzęt"
          note="Te same poziomy, ceny i modyfikatory rzutu dla mikrofonu, kamery, komputera i monitora."
        >
          <SpecField
            spec={MAX_LEVEL_SPEC}
            value={form.maxLevel}
            onChange={(value) =>
              edit(['equipment.maxLevel'], (old) => ({
                ...old,
                maxLevel: value,
              }))
            }
            problem={problems['equipment.maxLevel']}
          />
          {Array.from(
            { length: Math.max((levels ?? 1) - 1, 0) },
            (_, index) => (
              <NumberField
                key={`price-${index}`}
                label={`Cena poziomu ${index + 2}, zł`}
                help="Ile kosztuje kupno tego poziomu z poprzedniego."
                value={form.upgradePrices[index] ?? ''}
                onChange={(value) => setList('upgradePrices', index, value)}
                problem={problems[`equipment.upgradePrices.${index}`]}
              />
            ),
          )}
          {Array.from({ length: levels ?? 0 }, (_, index) => (
            <NumberField
              key={`modifier-${index}`}
              label={`Modyfikator rzutu na poziomie ${index + 1}`}
              help="Dodawany do rzutu k20; może być ujemny."
              value={form.rollModifiers[index] ?? ''}
              onChange={(value) => setList('rollModifiers', index, value)}
              problem={problems[`equipment.rollModifiers.${index}`]}
            />
          ))}
        </FieldGroup>

        <FieldGroup
          title="Punkty startu"
          layout="stack"
          note={`Poziomy trudności, z których gracz wybiera. Od 1 do ${ADMIN_SETTINGS_LIMITS.maxStartingPoints}.`}
          problem={problems['startingPoints']}
        >
          {form.startingPoints.map((point, index) => (
            <Paper key={point.key} variant="outlined" sx={{ p: 2 }}>
              <FieldGroup title={`Punkt startu ${index + 1}`}>
                <TextField
                  size="small"
                  label="Identyfikator"
                  value={point.id}
                  onChange={(event) =>
                    setPoint(index, 'id', (old) => ({
                      ...old,
                      id: event.target.value,
                    }))
                  }
                  error={problems[`startingPoints.${index}.id`] !== undefined}
                  helperText={
                    problems[`startingPoints.${index}.id`] ??
                    'Małe litery, cyfry i _, od litery. Nie zmienia się w grze.'
                  }
                  required
                />
                <TextField
                  size="small"
                  label="Nazwa"
                  value={point.name}
                  onChange={(event) =>
                    setPoint(index, 'name', (old) => ({
                      ...old,
                      name: event.target.value,
                    }))
                  }
                  error={problems[`startingPoints.${index}.name`] !== undefined}
                  helperText={
                    problems[`startingPoints.${index}.name`] ??
                    `Widzi ją gracz, do ${ADMIN_SETTINGS_LIMITS.nameMaxLength} znaków.`
                  }
                  required
                />
                <NumberField
                  label="Pieniądze na starcie, zł"
                  value={point.money}
                  onChange={(value) =>
                    setPoint(index, 'money', (old) => ({
                      ...old,
                      money: value,
                    }))
                  }
                  problem={problems[`startingPoints.${index}.money`]}
                />
                <NumberField
                  label="Subskrypcje na starcie"
                  value={point.subscriptions}
                  onChange={(value) =>
                    setPoint(index, 'subscriptions', (old) => ({
                      ...old,
                      subscriptions: value,
                    }))
                  }
                  problem={problems[`startingPoints.${index}.subscriptions`]}
                />
                <NumberField
                  label="Mnożnik wyniku, %"
                  help="100 to ×1, 140 to ×1,4."
                  value={point.scoreMultiplierPercent}
                  onChange={(value) =>
                    setPoint(index, 'scoreMultiplierPercent', (old) => ({
                      ...old,
                      scoreMultiplierPercent: value,
                    }))
                  }
                  problem={
                    problems[`startingPoints.${index}.scoreMultiplierPercent`]
                  }
                />
                {EQUIPMENT_ITEMS.map((item) => (
                  <NumberField
                    key={item}
                    label={`${ITEM_LABELS[item]}, poziom na starcie`}
                    value={point.equipment[item]}
                    onChange={(value) =>
                      setPoint(index, `equipment.${item}`, (old) => ({
                        ...old,
                        equipment: { ...old.equipment, [item]: value },
                      }))
                    }
                    problem={
                      problems[`startingPoints.${index}.equipment.${item}`]
                    }
                  />
                ))}
              </FieldGroup>
              <Button
                color="error"
                size="small"
                sx={{ mt: 1 }}
                disabled={form.startingPoints.length <= 1}
                aria-label={`Usuń punkt startu ${index + 1}`}
                onClick={() =>
                  edit(['startingPoints', 'bankruptcyLimit'], (old) => ({
                    ...old,
                    startingPoints: old.startingPoints.filter(
                      (_, at) => at !== index,
                    ),
                  }))
                }
              >
                Usuń
              </Button>
            </Paper>
          ))}
          <div>
            <Button
              variant="outlined"
              disabled={
                form.startingPoints.length >=
                ADMIN_SETTINGS_LIMITS.maxStartingPoints
              }
              onClick={() =>
                edit(['startingPoints'], (old) => ({
                  ...old,
                  startingPoints: [
                    ...old.startingPoints,
                    blankStartingPoint(old.nextKey),
                  ],
                  nextKey: old.nextKey + 1,
                }))
              }
            >
              Dodaj punkt startu
            </Button>
          </div>
        </FieldGroup>

        <FieldGroup
          title="Punkty do wyniku"
          note="Wynik to suma punktów za suby, kasę (gdy jest na plusie), sprzęt i tygodnie, razy mnożnik punktu startu."
          problem={problems['scoreWeights']}
        >
          {WEIGHT_KEYS.map((key) => (
            <NumberField
              key={key}
              label={WEIGHT_LABELS[key]}
              value={form.scoreWeights[key]}
              onChange={(value) =>
                edit([`scoreWeights.${key}`, 'scoreWeights'], (old) => ({
                  ...old,
                  scoreWeights: { ...old.scoreWeights, [key]: value },
                }))
              }
              problem={problems[`scoreWeights.${key}`]}
            />
          ))}
        </FieldGroup>

        <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Typography variant="body2" color="text.secondary">
            Zapis tworzy nową wersję i nowa tabela rankingu zaczyna się od zera.
            Kariery w toku grają dalej na swojej wersji.
          </Typography>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Zapisuję…' : 'Zapisz jako nową wersję'}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
