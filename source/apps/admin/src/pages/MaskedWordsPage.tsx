import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_CONTENT_PATHS,
  type AdminMaskedWord,
  type AdminMaskedWordInput,
} from '@pss/shared';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { ContentScreen, type ContentFormProps } from '../content/ContentScreen';
import { FormDialog } from '../content/FormDialog';
import { saveProblem } from '../content/saveProblem';
import { lettersAndDigitsProblem } from '../content/validation';
import { useSaveItem } from '../content/useContentCalls';

const PATH = ADMIN_CONTENT_PATHS.maskedWords;

function MaskedWordForm({
  item,
  onSaved,
  onClose,
}: ContentFormProps<AdminMaskedWord>) {
  const [word, setWord] = useState(item?.word ?? '');
  const [stem, setStem] = useState(item?.stem ?? false);
  const [wordProblem, setWordProblem] = useState<string | null>(null);
  const { save, saving, failure } = useSaveItem<
    AdminMaskedWordInput,
    AdminMaskedWord
  >(PATH);

  const problem = failure
    ? saveProblem(failure, {
        fields: {
          word: 'Tylko litery i cyfry, bez spacji i myślników, najwyżej 40 znaków.',
        },
        conflict: 'Takie słowo jest już na liście.',
      })
    : null;
  const shownWordProblem = wordProblem ?? problem?.fields['word'] ?? null;

  const submit = async () => {
    const found = lettersAndDigitsProblem(
      word,
      ADMIN_CONTENT_LIMITS.maskedWordMaxLength,
      'słowo',
    );
    setWordProblem(found);
    if (found) return;
    if (await save(item?.id ?? null, { word: word.trim(), stem })) onSaved();
  };

  return (
    <FormDialog
      title={item ? 'Edycja zakazanego słowa' : 'Nowe zakazane słowo'}
      saving={saving}
      problem={problem?.form ?? null}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <TextField
        label="Słowo"
        value={word}
        onChange={(event) => {
          setWord(event.target.value);
          setWordProblem(null);
        }}
        error={shownWordProblem !== null}
        helperText={
          shownWordProblem ??
          'Zapisujemy małymi literami, wielkość nie ma znaczenia.'
        }
        required
      />
      <FormControlLabel
        control={
          <Switch
            checked={stem}
            onChange={(event) => setStem(event.target.checked)}
          />
        }
        label="Obejmuje też odmiany (słowa zaczynające się od tego)"
      />
    </FormDialog>
  );
}

/** The masked words of streamer-friendly mode (docs/10-admin-panel.md). */
export function MaskedWordsPage() {
  return (
    <ContentScreen<AdminMaskedWord>
      title="Zakazane słowa"
      intro="Słowa, które tryb przyjazny dla streamera zasłania gwiazdkami w każdym tekście gry. Fraza ksywki z takim słowem w środku też zostanie zasłonięta."
      path={PATH}
      addLabel="Dodaj słowo"
      searchLabel="Szukaj słowa"
      emptyText="Lista jest pusta. Dodaj pierwsze słowo."
      columns={[
        { header: 'Słowo', render: ({ word }) => word },
        {
          header: 'Odmiany',
          render: ({ stem }) =>
            stem ? 'Tak, z odmianami' : 'Nie, tylko to słowo',
        },
      ]}
      describe={({ word }) => `słowo „${word}”`}
      searchText={({ word }) => word}
      remove={{
        question: ({ word }) =>
          `Usunąć słowo „${word}” z listy? Tryb przyjazny dla streamera przestanie je zasłaniać.`,
        refused: 'Nie można usunąć tego słowa.',
      }}
      renderForm={(props) => <MaskedWordForm {...props} />}
    />
  );
}
