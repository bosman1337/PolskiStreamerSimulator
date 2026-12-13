import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import {
  ADMIN_SETTINGS_LIMITS,
  ADMIN_SETTINGS_PATHS,
  type AdminOtherSettings,
} from '@pss/shared';
import { useCallback, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '../auth/useAuth';
import { saveProblem } from '../content/saveProblem';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';
import { FieldGroup, NumberField } from './fields';
import type { Problems } from './gameplayChecks';
import {
  blankPreset,
  checkOther,
  toOtherForm,
  type OtherForm,
  type PresetForm,
} from './otherChecks';

const SERVER_TEXTS = {
  fields: {
    supportLink:
      'Adres ma zaczynać się od https:// i mieć najwyżej 500 znaków albo być pusty.',
    nicknameMaxLength: 'Najdłuższa ksywka ma mieć od 3 do 40 znaków.',
    nicknameMinLength:
      'Najkrótsza ksywka ma mieć co najmniej 1 znak i nie więcej niż najdłuższa.',
    'thresholdPresets.*.id':
      'Identyfikator jest nieprawidłowy albo powtarza się w innym progu.',
    'thresholdPresets.*.name':
      'Nazwa jest nieprawidłowa albo powtarza się w innym progu.',
  },
  conflict:
    'Limity ksywek nie pasują do fraz ksywek: któraś fraza jest dłuższa niż najdłuższa ksywka minus 2, albo najkrótsza ksywka byłaby krótsza niż najkrótsza możliwa do ułożenia z fraz. Skróć frazy w „Frazach do ksywek” albo zmień limity.',
};

/** "13.12.2026, 10:30" in the browser's zone, or the text as it came. */
function savedAt(updatedAt: string): string {
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime())
    ? updatedAt
    : date.toLocaleString('pl-PL', { dateStyle: 'short', timeStyle: 'short' });
}

interface OtherFormProps {
  initial: AdminOtherSettings;
  onSaved: () => void;
}

function OtherSettingsForm({ initial, onSaved }: OtherFormProps) {
  const { call } = useAuth();
  const [form, setForm] = useState<OtherForm>(() =>
    toOtherForm(initial.settings),
  );
  const [problems, setProblems] = useState<Problems>({});
  const [formProblem, setFormProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // A second Enter before the state shows "saving" must not send a second PUT.
  const busy = useRef(false);

  const edit = (paths: string[], update: (form: OtherForm) => OtherForm) => {
    setForm(update);
    setProblems((old) =>
      Object.fromEntries(
        Object.entries(old).filter(([path]) => !paths.includes(path)),
      ),
    );
  };
  const setPreset = (
    index: number,
    path: string,
    update: (preset: PresetForm) => PresetForm,
  ) =>
    edit([`thresholdPresets.${index}.${path}`], (old) => ({
      ...old,
      presets: old.presets.map((preset, at) =>
        at === index ? update(preset) : preset,
      ),
    }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const checked = checkOther(form);
    if ('problems' in checked) {
      setProblems(checked.problems);
      setFormProblem(null);
      return;
    }
    busy.current = true;
    setSaving(true);
    setProblems({});
    setFormProblem(null);
    const result = await call<AdminOtherSettings>(ADMIN_SETTINGS_PATHS.other, {
      method: 'PUT',
      body: checked.settings,
    });
    busy.current = false;
    setSaving(false);
    if (result.ok) {
      onSaved();
    } else {
      const problem = saveProblem(result, SERVER_TEXTS);
      setProblems(problem.fields);
      setFormProblem(problem.form);
    }
  };

  const count = Object.keys(problems).length;
  const text = (path: string, label: string, help: string, value: string) => ({
    size: 'small' as const,
    label,
    value,
    error: problems[path] !== undefined,
    helperText: problems[path] ?? help,
  });

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <Stack spacing={4}>
        <Stack spacing={1}>
          {formProblem && <Alert severity="error">{formProblem}</Alert>}
          {count > 0 && (
            <Alert severity="error" role="alert">
              {count === 1
                ? 'Jedno pole wymaga poprawy.'
                : `Pola do poprawy: ${count}.`}{' '}
              Ustawienia nie zostały zapisane.
            </Alert>
          )}
        </Stack>

        <FieldGroup title="Link do wsparcia">
          <TextField
            {...text(
              'supportLink',
              'Adres linku',
              'Pokazywany w grze jako link, np. do Buy Me a Coffee. Tylko https://. Puste pole chowa link.',
              form.supportLink,
            )}
            onChange={(event) =>
              edit(['supportLink'], (old) => ({
                ...old,
                supportLink: event.target.value,
              }))
            }
          />
        </FieldGroup>

        <FieldGroup
          title="Ranking i ksywki"
          note="Limity ksywek muszą pasować do fraz w „Frazach do ksywek”; to sprawdza serwer."
        >
          <NumberField
            label="Wpisów w tabeli rankingu"
            help="Tyle najlepszych karier widać w rankingu."
            value={form.rankingSize}
            onChange={(value) =>
              edit(['rankingSize'], (old) => ({ ...old, rankingSize: value }))
            }
            problem={problems['rankingSize']}
          />
          <NumberField
            label="Najkrótsza ksywka, znaków"
            value={form.nicknameMinLength}
            onChange={(value) =>
              edit(['nicknameMinLength'], (old) => ({
                ...old,
                nicknameMinLength: value,
              }))
            }
            problem={problems['nicknameMinLength']}
          />
          <NumberField
            label="Najdłuższa ksywka, znaków"
            help="Od 3 do 40. Obowiązuje od razu; zapisane ksywki zostają."
            value={form.nicknameMaxLength}
            onChange={(value) =>
              edit(['nicknameMaxLength'], (old) => ({
                ...old,
                nicknameMaxLength: value,
              }))
            }
            problem={problems['nicknameMaxLength']}
          />
          <NumberField
            label="Porzucona kariera usuwana po, dniach"
            help="Kariery bez wpisu w rankingu, także zakończone, w których gracz nic nie zrobił przez tyle dni."
            value={form.abandonedCareerDays}
            onChange={(value) =>
              edit(['abandonedCareerDays'], (old) => ({
                ...old,
                abandonedCareerDays: value,
              }))
            }
            problem={problems['abandonedCareerDays']}
          />
        </FieldGroup>

        <FieldGroup
          title="Progi trudności"
          layout="stack"
          note={`Gotowe progi do wyboru w edytorze sytuacji (np. łatwy 8, średni 12). Od 0 do ${ADMIN_SETTINGS_LIMITS.maxThresholdPresets}.`}
          problem={problems['thresholdPresets']}
        >
          {form.presets.map((preset, index) => (
            <Paper key={preset.key} variant="outlined" sx={{ p: 2 }}>
              <FieldGroup title={`Próg ${index + 1}`}>
                <TextField
                  {...text(
                    `thresholdPresets.${index}.id`,
                    'Identyfikator',
                    'Małe litery, cyfry i _, od litery, np. very_hard.',
                    preset.id,
                  )}
                  onChange={(event) =>
                    setPreset(index, 'id', (old) => ({
                      ...old,
                      id: event.target.value,
                    }))
                  }
                />
                <TextField
                  {...text(
                    `thresholdPresets.${index}.name`,
                    'Nazwa',
                    'Widzi ją autor w edytorze, np. „Łatwy”.',
                    preset.name,
                  )}
                  onChange={(event) =>
                    setPreset(index, 'name', (old) => ({
                      ...old,
                      name: event.target.value,
                    }))
                  }
                />
                <NumberField
                  label="Próg rzutu"
                  help={`Od 1 do ${ADMIN_SETTINGS_LIMITS.maxThreshold}.`}
                  value={preset.threshold}
                  onChange={(value) =>
                    setPreset(index, 'threshold', (old) => ({
                      ...old,
                      threshold: value,
                    }))
                  }
                  problem={problems[`thresholdPresets.${index}.threshold`]}
                />
              </FieldGroup>
              <Button
                color="error"
                size="small"
                sx={{ mt: 1 }}
                aria-label={`Usuń próg ${index + 1}`}
                onClick={() =>
                  edit(['thresholdPresets'], (old) => ({
                    ...old,
                    presets: old.presets.filter((_, at) => at !== index),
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
                form.presets.length >= ADMIN_SETTINGS_LIMITS.maxThresholdPresets
              }
              onClick={() =>
                edit(['thresholdPresets'], (old) => ({
                  ...old,
                  presets: [...old.presets, blankPreset(old.nextKey)],
                  nextKey: old.nextKey + 1,
                }))
              }
            >
              Dodaj próg
            </Button>
          </div>
        </FieldGroup>

        <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
          <Typography variant="body2" color="text.secondary">
            Te ustawienia nie tworzą wersji i nie ruszają rankingu: zmiana
            działa od razu.
          </Typography>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Zapisuję…' : 'Zapisz ustawienia'}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}

/** The settings that are not versioned: a change works at once (docs/17-admin-settings.md). */
export function OtherSection() {
  const { call } = useAuth();
  const [saved, setSaved] = useState(false);
  const load = useCallback(
    (signal: AbortSignal) =>
      call<AdminOtherSettings>(ADMIN_SETTINGS_PATHS.other, { signal }),
    [call],
  );
  const { state, reload } = useAsync(load);

  return (
    <Stack spacing={3}>
      <Typography component="h2" variant="h5">
        Pozostałe ustawienia
      </Typography>
      {saved && (
        <Alert severity="success">Zapisano. Zmiana działa od razu.</Alert>
      )}
      <AsyncView state={state} onRetry={reload}>
        {(other) => (
          <>
            <Typography>
              Ostatnia zmiana: {savedAt(other.updatedAt)},{' '}
              {other.updatedBy ?? 'autor nieznany'}.
            </Typography>
            <OtherSettingsForm
              key={other.updatedAt}
              initial={other}
              onSaved={() => {
                setSaved(true);
                reload();
              }}
            />
          </>
        )}
      </AsyncView>
    </Stack>
  );
}
