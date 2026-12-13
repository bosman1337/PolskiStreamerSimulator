import {
  ADMIN_SITUATIONS_PATH,
  type AdminSituationSummary,
  type NumberRange,
} from '@pss/shared';
import Button from '@mui/material/Button';
import { useMemo, useState } from 'react';
import { ContentScreen } from '../content/ContentScreen';
import { StatusesWarning, useStatuses } from '../content/StatusesLoad';
import { EnabledSwitch } from '../situations/EnabledSwitch';
import { keepSituation, NO_FILTER } from '../situations/filters';
import { CoveragePanel } from '../situations/CoveragePanel';
import { SituationFilters } from '../situations/SituationFilters';
import { SituationForm } from '../situations/SituationForm';

const range = ({ from, to }: NumberRange) => `${from} do ${to}`;

/** The situations of the game: what a player decides on, with the choices it offers. */
export function SituationsPage() {
  const { statuses, failed, reload } = useStatuses();
  const [filter, setFilter] = useState(NO_FILTER);
  const keep = useMemo(() => keepSituation(filter), [filter]);
  const statusName = (id: string) =>
    statuses.find((status) => status.id === id)?.name ?? 'nieznany status';

  return (
    <>
      {failed && (
        <StatusesWarning
          consequence="nazwy statusów na liście i filtr po statusie są niepełne."
          onRetry={reload}
        />
      )}
      <ContentScreen<AdminSituationSummary>
        title="Sytuacje"
        intro="Sytuacja to zdarzenie, przed którym gracz wybiera jedną z dwóch albo trzech możliwości. Wypada tylko, gdy jest włączona, a odklejka, tydzień i statusy gracza pasują do jej warunków. Sytuacji się nie usuwa, tylko ukrywa: ukryta nie wypada, a dziennik kariery nadal ją pamięta."
        path={ADMIN_SITUATIONS_PATH}
        addLabel="Dodaj sytuację"
        searchLabel="Szukaj sytuacji po tytule"
        emptyText="Lista jest pusta. Nie ma jeszcze żadnej sytuacji."
        columns={[
          { header: 'Tytuł', render: ({ title }) => title },
          { header: 'Odklejka', render: ({ odklejka }) => range(odklejka) },
          {
            header: 'Tygodnie',
            render: ({ weeks }) => (weeks === null ? 'Każdy' : range(weeks)),
          },
          {
            header: 'Wymagany status',
            render: ({ requiredStatusId }) =>
              requiredStatusId === null ? 'Brak' : statusName(requiredStatusId),
          },
          {
            header: 'Priorytet',
            render: ({ priority }) => (priority ? 'Tak' : 'Nie'),
          },
        ]}
        describe={({ title }) => `sytuację „${title}”`}
        searchText={({ title }) => title}
        remove={{
          question: ({ title }) =>
            `Ukryć sytuację „${title}”? Przestanie wypadać. Kariery, które właśnie ją pokazują, kończą ten krok bez zmian, a dziennik kariery nadal ją pamięta.`,
          refused: 'Nie można ukryć tej sytuacji.',
        }}
        hiding={{
          isHidden: ({ hidden }) => hidden,
          restoreRefused: 'Nie można przywrócić tej sytuacji.',
          stateLabels: { hidden: 'Ukryta', shown: 'Widoczna' },
        }}
        above={(items) => (
          <CoveragePanel situations={items} statuses={statuses} />
        )}
        filters={{
          controls: (
            <SituationFilters
              filter={filter}
              onChange={setFilter}
              statuses={statuses}
            />
          ),
          keep,
        }}
        rowActions={(item, outcome) => (
          <>
            <Button
              size="small"
              aria-label={`Duplikuj sytuację „${item.title}”`}
              onClick={outcome.copy}
            >
              Duplikuj
            </Button>
            <EnabledSwitch item={item} outcome={outcome} />
          </>
        )}
        renderForm={(props) => <SituationForm {...props} statuses={statuses} />}
      />
    </>
  );
}
