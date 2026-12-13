import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_CONTENT_PATHS,
  CHAT_MOMENTS,
  type AdminChatMessage,
  type AdminChatMessageInput,
  type ChatMoment,
} from '@pss/shared';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { useState } from 'react';
import { ContentScreen, type ContentFormProps } from '../content/ContentScreen';
import { FormDialog } from '../content/FormDialog';
import { PlaceholderInput } from '../content/PlaceholderInput';
import { placeholderProblem, previewText } from '../content/placeholders';
import {
  parseRange,
  RangeFields,
  rangeToText,
  type RangeText,
} from '../content/RangeFields';
import { saveProblem } from '../content/saveProblem';
import { useSaveItem } from '../content/useContentCalls';
import { oneLineProblem, textLength } from '../content/validation';

const PATH = ADMIN_CONTENT_PATHS.chatMessages;
const MAX = ADMIN_CONTENT_LIMITS.chatTextMaxLength;

const MOMENT_LABELS: Record<ChatMoment, string> = {
  any: 'Dowolny moment',
  success: 'Po sukcesie (także krytycznym)',
  failure: 'Po porażce (także krytycznej)',
  critical: 'Po wyniku krytycznym',
};

function textProblem(text: string): string | null {
  const length = textLength(text);
  if (length === 0) return 'Wpisz wiadomość.';
  if (length > MAX) return `Za długa: najwyżej ${MAX} znaków.`;
  return oneLineProblem(text) ?? placeholderProblem(text, 'player');
}

function ChatMessageForm({
  item,
  onSaved,
  onClose,
}: ContentFormProps<AdminChatMessage>) {
  const [text, setText] = useState(item?.text ?? '');
  const [range, setRange] = useState<RangeText>(rangeToText(item?.odklejka));
  const [moment, setMoment] = useState<ChatMoment>(item?.moment ?? 'any');
  const [problems, setProblems] = useState<{
    text: string | null;
    range: string | null;
  }>({ text: null, range: null });
  const { save, saving, failure } = useSaveItem<
    AdminChatMessageInput,
    AdminChatMessage
  >(PATH);

  const server = failure
    ? saveProblem(failure, {
        fields: {
          text: 'Wiadomość jest nieprawidłowa: do 200 znaków, bez znaków sterujących, a z nawiasów tylko {{gracz}}.',
          odklejka:
            'Zakres odklejki jest nieprawidłowy: liczby całkowite od 0 do 100, początek nie większy od końca.',
          moment: 'Wybierz moment.',
        },
        conflict: 'Taka wiadomość już jest.',
      })
    : null;

  const submit = async () => {
    const parsed = parseRange(range);
    const next = {
      text: textProblem(text),
      range: 'problem' in parsed ? parsed.problem : null,
    };
    setProblems(next);
    if (next.text || next.range || 'problem' in parsed) return;
    const saved = await save(item?.id ?? null, {
      text: text.trim(),
      odklejka: parsed.range,
      moment,
    });
    if (saved) onSaved();
  };

  const shownText = problems.text ?? server?.fields['text'] ?? null;
  const shownRange = problems.range ?? server?.fields['odklejka'] ?? null;
  const preview = text.trim() === '' ? null : previewText(text.trim());

  return (
    <FormDialog
      title={item ? 'Edycja wiadomości' : 'Nowa wiadomość'}
      saving={saving}
      problem={server?.form ?? null}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <PlaceholderInput
        label="Wiadomość"
        value={text}
        onChange={(next) => {
          setText(next);
          setProblems((now) => ({ ...now, text: null }));
        }}
        rule="player"
        error={shownText !== null}
        helperText={
          shownText ??
          (preview
            ? `Tak zobaczy ją gracz: ${preview}`
            : 'Zmienna {{gracz}} wstawia ksywkę gracza.')
        }
        required
      />
      <RangeFields
        label="Odklejka"
        value={range}
        onChange={(next) => {
          setRange(next);
          setProblems((now) => ({ ...now, range: null }));
        }}
        problem={shownRange}
        help="Wiadomość pojawia się na czacie tylko przy odklejce gracza z tego zakresu (0 to spokój, 100 to pełna odklejka)."
      />
      <TextField
        select
        label="Moment"
        value={moment}
        onChange={(event) => setMoment(event.target.value as ChatMoment)}
        error={server?.fields['moment'] !== undefined}
        helperText={
          server?.fields['moment'] ??
          'Kiedy wiadomość może się pojawić: zawsze, albo po wyniku rzutu.'
        }
      >
        {CHAT_MOMENTS.map((value) => (
          <MenuItem key={value} value={value}>
            {MOMENT_LABELS[value]}
          </MenuItem>
        ))}
      </TextField>
    </FormDialog>
  );
}

/** The pool of viewer messages of the stream chat (docs/10-admin-panel.md). */
export function ChatMessagesPage() {
  return (
    <ContentScreen<AdminChatMessage>
      title="Wiadomości czatu"
      intro="Widzowie na czacie streama. Czat to dekoracja: nie wpływa na grę. Gra losuje wiadomości z zakresem odklejki, w który wpada gracz."
      path={PATH}
      addLabel="Dodaj wiadomość"
      searchLabel="Szukaj wiadomości"
      emptyText="Lista jest pusta. Dodaj pierwszą wiadomość."
      columns={[
        { header: 'Wiadomość', render: ({ text }) => text },
        {
          header: 'Odklejka',
          render: ({ odklejka }) => `${odklejka.from} do ${odklejka.to}`,
        },
        { header: 'Moment', render: ({ moment }) => MOMENT_LABELS[moment] },
      ]}
      describe={({ text }) => `wiadomość „${text}”`}
      searchText={({ text }) => text}
      remove={{
        question: ({ text }) => `Usunąć wiadomość „${text}”?`,
        refused: 'Nie można usunąć tej wiadomości.',
      }}
      renderForm={(props) => <ChatMessageForm {...props} />}
    />
  );
}
