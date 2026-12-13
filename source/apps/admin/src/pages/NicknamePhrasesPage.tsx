import {
  ADMIN_CONTENT_PATHS,
  NICKNAME_PHRASE_KINDS,
  type AdminNicknamePhrase,
  type AdminNicknamePhraseInput,
  type NicknamePhraseKind,
} from '@pss/shared';
import Alert from '@mui/material/Alert';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { ContentScreen, type ContentFormProps } from '../content/ContentScreen';
import { FormDialog } from '../content/FormDialog';
import { saveProblem } from '../content/saveProblem';
import { lettersAndDigitsProblem, PHRASE_CEILING } from '../content/validation';
import { useSaveItem } from '../content/useContentCalls';

/**
 * What the API checks about a phrase (docs/16-admin-content.md): the limits are settings, so
 * the sentence says what they are made of, not a number.
 */
const PHRASE_LENGTH_RULES =
  'Ta fraza się nie nadaje. Może mieć tylko litery i cyfry. Musi się zmieścić w ksywce: najwyżej tyle znaków, ile ma najdłuższa ksywka minus dwa (podkreślnik i co najmniej jeden znak drugiej części), a razem z podkreślnikiem i najkrótszą frazą drugiego rodzaju musi dawać ksywkę co najmniej tak długą, jak najkrótsza dozwolona. Limity ksywek są w ustawieniach gry.';

const PATH = ADMIN_CONTENT_PATHS.nicknamePhrases;

const KIND_LABELS: Record<NicknamePhraseKind, string> = {
  beginning: 'Początek ksywki',
  ending: 'Koniec ksywki',
};

function maskedWarning(words: readonly string[]): string {
  return `Zawiera zakazane słowo: ${words.join(', ')}. Tryb przyjazny dla streamera zasłoni tę frazę w ksywkach.`;
}

function PhraseForm({
  item,
  onSaved,
  onClose,
}: ContentFormProps<AdminNicknamePhrase>) {
  const [text, setText] = useState(item?.text ?? '');
  const [kind, setKind] = useState<NicknamePhraseKind>(
    item?.kind ?? 'beginning',
  );
  const [textProblem, setTextProblem] = useState<string | null>(null);
  const { save, saving, failure } = useSaveItem<
    AdminNicknamePhraseInput,
    AdminNicknamePhrase
  >(PATH);

  const problem = failure
    ? saveProblem(failure, {
        fields: {
          text: PHRASE_LENGTH_RULES,
          kind: 'Wybierz rodzaj frazy.',
        },
        conflict:
          'Nie da się zapisać: taka fraza już jest (ten sam rodzaj i tekst, wielkość liter nie ma znaczenia) albo to jedyna fraza swojego rodzaju, a lista musi mieć co najmniej jeden początek i jeden koniec.',
      })
    : null;
  const shownTextProblem = textProblem ?? problem?.fields['text'] ?? null;

  const submit = async () => {
    const found = lettersAndDigitsProblem(
      text,
      PHRASE_CEILING,
      'frazę',
      PHRASE_LENGTH_RULES,
    );
    setTextProblem(found);
    if (found) return;
    const saved = await save(item?.id ?? null, { text: text.trim(), kind });
    if (!saved) return;
    onSaved(
      saved.maskedWords.length > 0
        ? {
            text: `Zapisano. ${maskedWarning(saved.maskedWords)}`,
            severity: 'warning',
          }
        : undefined,
    );
  };

  return (
    <FormDialog
      title={item ? 'Edycja frazy' : 'Nowa fraza'}
      saving={saving}
      problem={problem?.form ?? null}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      {item && item.maskedWords.length > 0 && (
        <Alert severity="warning">{maskedWarning(item.maskedWords)}</Alert>
      )}
      <TextField
        label="Fraza"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setTextProblem(null);
        }}
        error={shownTextProblem !== null}
        helperText={
          shownTextProblem ??
          'Tylko litery i cyfry. Ksywka to początek i koniec połączone podkreślnikiem.'
        }
        required
      />
      <TextField
        select
        label="Rodzaj"
        value={kind}
        onChange={(event) => setKind(event.target.value as NicknamePhraseKind)}
        error={problem?.fields['kind'] !== undefined}
        helperText={problem?.fields['kind']}
      >
        {NICKNAME_PHRASE_KINDS.map((value) => (
          <MenuItem key={value} value={value}>
            {KIND_LABELS[value]}
          </MenuItem>
        ))}
      </TextField>
    </FormDialog>
  );
}

/** The phrases the nickname generator joins (docs/10-admin-panel.md). */
export function NicknamePhrasesPage() {
  return (
    <ContentScreen<AdminNicknamePhrase>
      title="Frazy do ksywek"
      intro="Ksywka to początek i koniec połączone podkreślnikiem, czasem z liczbą. Z tych samych fraz powstają postacie z tekstów i widzowie na czacie. Lista musi mieć co najmniej jeden początek i jeden koniec."
      path={PATH}
      addLabel="Dodaj frazę"
      searchLabel="Szukaj frazy"
      emptyText="Lista jest pusta. Bez początku i końca gra nie wygeneruje ksywki, więc dodaj po jednym."
      columns={[
        { header: 'Fraza', render: ({ text }) => text },
        { header: 'Rodzaj', render: ({ kind }) => KIND_LABELS[kind] },
        {
          header: 'Uwagi',
          render: ({ maskedWords }) =>
            maskedWords.length > 0
              ? `Uwaga: zawiera zakazane słowo (${maskedWords.join(', ')})`
              : '',
        },
      ]}
      describe={({ text, kind }) =>
        `frazę „${text}” (${KIND_LABELS[kind].toLowerCase()})`
      }
      searchText={({ text }) => text}
      remove={{
        question: ({ text }) =>
          `Usunąć frazę „${text}”? Ksywki, które już powstały, zostają jak są.`,
        refused:
          'Nie można usunąć: lista musi mieć co najmniej jeden początek i jeden koniec ksywki.',
      }}
      renderForm={(props) => <PhraseForm {...props} />}
    />
  );
}
