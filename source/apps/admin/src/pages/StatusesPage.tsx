import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_CONTENT_PATHS,
  type AdminStatus,
  type AdminStatusInput,
} from '@pss/shared';
import { useState } from 'react';
import { ContentScreen, type ContentFormProps } from '../content/ContentScreen';
import {
  draftFromEffect,
  effectsFromDrafts,
  describeEffect,
  STATUS_EFFECT_KINDS,
  type EffectDraft,
} from '../content/effects';
import { EffectsEditor } from '../content/EffectsEditor';
import { FormDialog } from '../content/FormDialog';
import {
  descriptionProblem,
  NameAndDescription,
  nameProblem,
} from '../content/NameAndDescription';
import { saveProblem } from '../content/saveProblem';
import { useSaveItem } from '../content/useContentCalls';

const PATH = ADMIN_CONTENT_PATHS.statuses;
const MAX_EFFECTS = ADMIN_CONTENT_LIMITS.maxEffects;

function StatusForm({ item, onSaved, onClose }: ContentFormProps<AdminStatus>) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [drafts, setDrafts] = useState<EffectDraft[]>(
    () => item?.effects.map(draftFromEffect) ?? [],
  );
  const [problems, setProblems] = useState<{
    name: string | null;
    description: string | null;
    effects: (string | null)[];
  }>({ name: null, description: null, effects: [] });
  const { save, saving, failure } = useSaveItem<AdminStatusInput, AdminStatus>(
    PATH,
  );

  const server = failure
    ? saveProblem(failure, {
        fields: {
          name: 'Nazwa jest nieprawidłowa: od 1 do 60 znaków, bez znaków sterujących i bez zmiennych w nawiasach.',
          description:
            'Opis jest nieprawidłowy: do 500 znaków, a ze zmiennych tylko {{nazwa}}, {{nazwa2}}, {{nazwa3}}, {{gracz}} i {{gracz:a|b}}.',
          effects:
            'Ten efekt jest nieprawidłowy. Sprawdź liczby w tym wierszu.',
        },
        conflict: 'Status o takiej nazwie już jest wśród widocznych.',
      })
    : null;
  const serverRows = drafts.map(
    (_, index) =>
      Object.entries(server?.fields ?? {}).find(([path]) =>
        path.startsWith(`effects.${index}`),
      )?.[1] ?? null,
  );

  const submit = async () => {
    const checked = effectsFromDrafts(drafts);
    const next = {
      name: nameProblem(name),
      description: descriptionProblem(description),
      effects: 'problems' in checked ? checked.problems : [],
    };
    setProblems(next);
    if (next.name || next.description || 'problems' in checked) return;
    const saved = await save(item?.id ?? null, {
      name: name.trim(),
      description: description.trim(),
      effects: checked.effects.flatMap((effect) =>
        effect.kind === 'growth' || effect.kind === 'weeklyPayment'
          ? [effect]
          : [],
      ),
    });
    if (saved) onSaved();
  };

  return (
    <FormDialog
      title={item ? 'Edycja statusu' : 'Nowy status'}
      saving={saving}
      problem={server?.form ?? null}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <NameAndDescription
        what="statusu"
        name={name}
        description={description}
        onName={(next) => {
          setName(next);
          setProblems((now) => ({ ...now, name: null }));
        }}
        onDescription={(next) => {
          setDescription(next);
          setProblems((now) => ({ ...now, description: null }));
        }}
        nameProblem={problems.name ?? server?.fields['name'] ?? null}
        descriptionProblem={
          problems.description ?? server?.fields['description'] ?? null
        }
      />
      <EffectsEditor
        label="Efekty tygodniowe"
        drafts={drafts}
        onChange={(next) => {
          setDrafts(next);
          setProblems((now) => ({ ...now, effects: [] }));
        }}
        kinds={STATUS_EFFECT_KINDS}
        problems={drafts.map(
          (_, index) => problems.effects[index] ?? serverRows[index] ?? null,
        )}
        max={MAX_EFFECTS}
        emptyText="Status bez efektów odblokowuje sytuacje i wybory, ale sam nic nie zmienia."
      />
    </FormDialog>
  );
}

/** Statuses a player can hold for the rest of the career (docs/10-admin-panel.md). */
export function StatusesPage() {
  return (
    <ContentScreen<AdminStatus>
      title="Statusy"
      intro="Status gracz zdobywa w trakcie kariery i ma go do jej końca. Może dawać efekty co tydzień: kasę albo zmianę wzrostu subów. Statusu się nie usuwa, tylko ukrywa: kariery, które go mają, działają dalej."
      path={PATH}
      addLabel="Dodaj status"
      searchLabel="Szukaj statusu"
      emptyText="Lista jest pusta. Dodaj pierwszy status."
      columns={[
        { header: 'Nazwa', render: ({ name }) => name },
        {
          header: 'Efekty tygodniowe',
          render: ({ effects }) =>
            effects.length === 0
              ? 'Bez efektów'
              : effects.map((effect) => describeEffect(effect)).join('; '),
        },
      ]}
      describe={({ name }) => `status „${name}”`}
      searchText={({ name, description }) => `${name} ${description}`}
      remove={{
        question: ({ name }) =>
          `Ukryć status „${name}”? Kariery, które go mają, działają dalej, ale nowe efekty nie mogą go już nadawać.`,
        refused: 'Nie można ukryć tego statusu.',
      }}
      hiding={{
        isHidden: ({ hidden }) => hidden,
        restoreRefused:
          'Nie można przywrócić: jest już widoczny status o tej nazwie. Zmień jedną z nazw.',
      }}
      renderForm={(props) => <StatusForm {...props} />}
    />
  );
}
