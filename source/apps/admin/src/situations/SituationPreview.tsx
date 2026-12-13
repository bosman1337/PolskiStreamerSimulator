import type { Gender } from '@pss/shared';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormLabel from '@mui/material/FormLabel';
import Paper from '@mui/material/Paper';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { useId, useMemo, useState } from 'react';
import type { StatusOption } from '../content/EffectsEditor';
import { buildPreview, type PreviewChoice } from './preview';
import type { SituationDraft } from './situationDraft';

function ChoicePreview({ choice }: { choice: PreviewChoice }) {
  return (
    <Paper component="li" variant="outlined" sx={{ p: 2, listStyle: 'none' }}>
      <Stack spacing={1}>
        <Typography component="h4" variant="subtitle1">
          {choice.label || 'Wybór bez tekstu'}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {choice.facts.join(' · ')}
        </Typography>
        {choice.requirements.length > 0 && (
          <Typography variant="body2">
            Wymaga: {choice.requirements.join(', ')}
          </Typography>
        )}
        <Stack component="ul" spacing={0.5} sx={{ m: 0, p: 0 }}>
          {choice.results.map((result) => (
            <Typography
              key={result.title}
              component="li"
              variant="body2"
              sx={{ listStyle: 'none' }}
            >
              <strong>{result.title}:</strong>{' '}
              {result.text || '(brak tekstu wyniku)'}{' '}
              <em>({result.effects})</em>
            </Typography>
          ))}
        </Stack>
      </Stack>
    </Paper>
  );
}

/**
 * The situation of the form as the player will read it, with example nicknames in the
 * place of the variables. It is shown on request: it follows every change of the form.
 */
export function SituationPreview({
  draft,
  statuses,
}: {
  draft: SituationDraft;
  statuses: readonly StatusOption[];
}) {
  const [open, setOpen] = useState(false);
  const [gender, setGender] = useState<Gender>('male');
  const regionId = useId();
  const headingId = useId();

  return (
    <Stack component="section" spacing={2} aria-labelledby={headingId}>
      <Stack
        direction="row"
        spacing={2}
        sx={{ alignItems: 'center', justifyContent: 'space-between' }}
      >
        <Typography id={headingId} component="h2" variant="h6">
          Podgląd jak w grze
        </Typography>
        <Button
          variant="outlined"
          aria-expanded={open}
          aria-controls={regionId}
          onClick={() => setOpen((now) => !now)}
        >
          {open ? 'Ukryj podgląd' : 'Pokaż podgląd'}
        </Button>
      </Stack>
      <div id={regionId}>
        {open && (
          <PreviewBody
            draft={draft}
            statuses={statuses}
            gender={gender}
            onGender={setGender}
          />
        )}
      </div>
    </Stack>
  );
}

function PreviewBody({
  draft,
  statuses,
  gender,
  onGender,
}: {
  draft: SituationDraft;
  statuses: readonly StatusOption[];
  gender: Gender;
  onGender: (gender: Gender) => void;
}) {
  const genderId = useId();
  const preview = useMemo(
    () =>
      buildPreview(
        draft,
        (id) =>
          statuses.find((status) => status.id === id)?.name ?? 'wybrany status',
        gender,
      ),
    [draft, statuses, gender],
  );
  return (
    <Stack spacing={2}>
      <FormControl>
        <FormLabel id={genderId}>Płeć gracza w podglądzie</FormLabel>
        <RadioGroup
          row
          aria-labelledby={genderId}
          value={gender}
          onChange={(event) => onGender(event.target.value as Gender)}
        >
          <FormControlLabel
            value="male"
            control={<Radio />}
            label="Mężczyzna"
          />
          <FormControlLabel
            value="female"
            control={<Radio />}
            label="Kobieta"
          />
        </RadioGroup>
      </FormControl>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography>{preview.text || '(sytuacja bez treści)'}</Typography>
      </Paper>
      <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0 }}>
        {preview.choices.map((choice, index) => (
          <ChoicePreview key={index} choice={choice} />
        ))}
      </Stack>
      <Typography variant="body2" color="text.secondary">
        Ksywki są przykładowe: gracz to Szalony_Kabanos, postacie poboczne to
        Wąsaty_Dzik77, KrolowaLodu i xXDarkPierogXx. Bonus ze sprzętu i szansę
        na sukces liczy gra, kiedy gracz rzuca kością.
      </Typography>
    </Stack>
  );
}
