import type { Effect, NumberRange } from '@pss/shared';
import { useState } from 'react';
import type { ContentFormProps } from './ContentScreen';
import {
  draftFromEffect,
  effectsFromDrafts,
  type EffectDraft,
} from './effects';
import { EffectsEditor, type StatusOption } from './EffectsEditor';
import { FormDialog } from './FormDialog';
import {
  descriptionProblem,
  NameAndDescription,
  nameProblem,
} from './NameAndDescription';
import {
  parseRange,
  RangeFields,
  rangeToText,
  type RangeText,
} from './RangeFields';
import { saveProblem } from './saveProblem';
import { useSaveItem } from './useContentCalls';
import type { EffectKind } from '@pss/shared';

/** What a status and a sponsor share: a name, a description and a list of effects. */
export interface EffectsContentItem {
  id: string;
  name: string;
  description: string;
  effects: Effect[];
  odklejka?: NumberRange;
}

/** What the form sends before a kind turns it into its own body. */
export interface EffectsContentParts {
  name: string;
  description: string;
  effects: Effect[];
  odklejka: NumberRange;
}

export interface EffectsContentTexts {
  /** Titles of the window. */
  create: string;
  edit: string;
  /** The name in the help text and in the sentences about it: "statusu". */
  what: string;
  /** What 409 means: the name is taken by a visible item. */
  conflict: string;
  effectsLabel: string;
  emptyEffects: string;
}

interface EffectsContentFormProps<
  Item extends EffectsContentItem,
  Input,
> extends ContentFormProps<Item> {
  path: string;
  texts: EffectsContentTexts;
  kinds: readonly EffectKind[];
  /** How few effects are allowed (0 for a status, 1 for a sponsor). */
  minEffects: number;
  max: number;
  /** A sponsor has a range of odklejka in which it is offered. */
  withRange: boolean;
  statuses?: readonly StatusOption[];
  toInput: (parts: EffectsContentParts) => Input;
}

const RANGE_HELP =
  'Sponsor jest oferowany tylko graczowi, którego odklejka mieści się w tym zakresie (0 to spokój, 100 to pełna odklejka).';

/**
 * The form of a status or a sponsor: both have a name, a description with a preview of its
 * placeholders and an editor of effects; a sponsor has also the range of odklejka.
 * Everything typed is checked before the request, and what the API refuses is said in
 * Polish next to the field or the row of the effect.
 */
export function EffectsContentForm<Item extends EffectsContentItem, Input>({
  item,
  onSaved,
  onClose,
  path,
  texts,
  kinds,
  minEffects,
  max,
  withRange,
  statuses,
  toInput,
}: EffectsContentFormProps<Item, Input>) {
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [drafts, setDrafts] = useState<EffectDraft[]>(
    () => item?.effects.map(draftFromEffect) ?? [],
  );
  const [range, setRange] = useState<RangeText>(rangeToText(item?.odklejka));
  const [problems, setProblems] = useState<{
    name: string | null;
    description: string | null;
    range: string | null;
    list: string | null;
    rows: (string | null)[];
  }>({ name: null, description: null, range: null, list: null, rows: [] });
  const { save, saving, failure } = useSaveItem<Input, Item>(path);

  const server = failure
    ? saveProblem(failure, {
        fields: {
          name: 'Nazwa jest nieprawidłowa: od 1 do 60 znaków, bez znaków sterujących i bez zmiennych w nawiasach.',
          description:
            'Opis jest nieprawidłowy: do 500 znaków, a ze zmiennych tylko {{nazwa}}, {{nazwa2}}, {{nazwa3}}, {{gracz}} i {{gracz:a|b}}.',
          odklejka:
            'Zakres odklejki jest nieprawidłowy: liczby całkowite od 0 do 100, początek nie większy od końca.',
          effects: `Lista efektów jest nieprawidłowa: od ${minEffects} do ${max}.`,
          'effects.*':
            'Ten efekt jest nieprawidłowy. Sprawdź liczby w tym wierszu.',
          'effects.*.statusId':
            'Wybierz status, który istnieje i nie jest ukryty.',
        },
        conflict: texts.conflict,
      })
    : null;
  const serverRows = drafts.map(
    (_, index) =>
      Object.entries(server?.fields ?? {}).find(([path]) =>
        new RegExp(`^effects\\.${index}(\\.|$)`).test(path),
      )?.[1] ?? null,
  );

  const submit = async () => {
    const checked = effectsFromDrafts(drafts);
    const parsed = withRange
      ? parseRange(range)
      : { range: { from: 0, to: 100 } };
    const next = {
      name: nameProblem(name),
      description: descriptionProblem(description),
      range: 'problem' in parsed ? parsed.problem : null,
      list:
        drafts.length < minEffects ? 'Dodaj co najmniej jeden efekt.' : null,
      rows: 'problems' in checked ? checked.problems : [],
    };
    setProblems(next);
    if (
      next.name ||
      next.description ||
      next.range ||
      next.list ||
      'problems' in checked ||
      'problem' in parsed
    ) {
      return;
    }
    const saved = await save(
      item?.id ?? null,
      toInput({
        name: name.trim(),
        description: description.trim(),
        effects: checked.effects,
        odklejka: parsed.range,
      }),
    );
    if (saved) onSaved();
  };

  const clear = (field: keyof typeof problems) => (): void =>
    setProblems((now) => ({ ...now, [field]: field === 'rows' ? [] : null }));

  return (
    <FormDialog
      title={item ? texts.edit : texts.create}
      saving={saving}
      problem={server?.form ?? null}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <NameAndDescription
        what={texts.what}
        name={name}
        description={description}
        onName={(next) => {
          setName(next);
          clear('name')();
        }}
        onDescription={(next) => {
          setDescription(next);
          clear('description')();
        }}
        nameProblem={problems.name ?? server?.fields['name'] ?? null}
        descriptionProblem={
          problems.description ?? server?.fields['description'] ?? null
        }
      />
      {withRange && (
        <RangeFields
          label="Odklejka"
          value={range}
          onChange={(next) => {
            setRange(next);
            clear('range')();
          }}
          problem={problems.range ?? server?.fields['odklejka'] ?? null}
          help={RANGE_HELP}
        />
      )}
      <EffectsEditor
        label={texts.effectsLabel}
        drafts={drafts}
        onChange={(next) => {
          setDrafts(next);
          clear('rows')();
          clear('list')();
        }}
        kinds={kinds}
        statuses={statuses}
        problems={drafts.map(
          (_, index) => problems.rows[index] ?? serverRows[index] ?? null,
        )}
        listProblem={problems.list ?? server?.fields['effects'] ?? null}
        max={max}
        emptyText={texts.emptyEffects}
      />
    </FormDialog>
  );
}
