import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_CONTENT_PATHS,
  type AdminStatus,
  type AdminStatusInput,
} from '@pss/shared';
import { ContentScreen, type ContentFormProps } from '../content/ContentScreen';
import {
  describeEffect,
  isWeeklyEffect,
  STATUS_EFFECT_KINDS,
} from '../content/effects';
import { EffectsContentForm } from '../content/EffectsContentForm';

const PATH = ADMIN_CONTENT_PATHS.statuses;

function StatusForm(props: ContentFormProps<AdminStatus>) {
  return (
    <EffectsContentForm<AdminStatus, AdminStatusInput>
      {...props}
      path={PATH}
      texts={{
        create: 'Nowy status',
        edit: 'Edycja statusu',
        what: 'statusu',
        conflict: 'Status o takiej nazwie już jest wśród widocznych.',
        effectsLabel: 'Efekty tygodniowe',
        emptyEffects:
          'Status bez efektów odblokowuje sytuacje i wybory, ale sam nic nie zmienia.',
      }}
      kinds={STATUS_EFFECT_KINDS}
      minEffects={0}
      max={ADMIN_CONTENT_LIMITS.maxEffects}
      withRange={false}
      toInput={({ name, description, effects }) => ({
        name,
        description,
        // The editor offers the weekly kinds only.
        effects: effects.filter(isWeeklyEffect),
      })}
    />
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
