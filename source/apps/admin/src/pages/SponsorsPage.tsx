import {
  ADMIN_CONTENT_LIMITS,
  ADMIN_CONTENT_PATHS,
  type AdminSponsor,
  type AdminSponsorInput,
  type AdminStatus,
} from '@pss/shared';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import { ContentScreen, type ContentFormProps } from '../content/ContentScreen';
import { describeEffect, SPONSOR_EFFECT_KINDS } from '../content/effects';
import { EffectsContentForm } from '../content/EffectsContentForm';
import type { StatusOption } from '../content/EffectsEditor';
import { useContentList } from '../content/useContentCalls';

const PATH = ADMIN_CONTENT_PATHS.sponsors;

/**
 * The statuses an effect may grant: the visible ones, and the hidden ones a sponsor
 * already names (the API lets them stay, so the editor must not lose them). A name that
 * is not in the list, e.g. while it is still loading, is a status that is not known.
 */
export function statusOptions(
  statuses: readonly AdminStatus[],
  named: readonly string[],
): StatusOption[] {
  const options = statuses
    .filter(({ hidden, id }) => !hidden || named.includes(id))
    .map(({ id, name, hidden }) => ({
      id,
      name: hidden ? `${name} (ukryty)` : name,
    }));
  const missing = [...new Set(named)]
    .filter((id) => !statuses.some((status) => status.id === id))
    .map((id) => ({ id, name: 'Nieznany status' }));
  return [...options, ...missing];
}

function namedStatuses(item: AdminSponsor | null): string[] {
  return (
    item?.effects.flatMap((effect) =>
      effect.kind === 'grantStatus' ? [effect.statusId] : [],
    ) ?? []
  );
}

function SponsorForm({
  statuses,
  ...props
}: ContentFormProps<AdminSponsor> & { statuses: readonly AdminStatus[] }) {
  return (
    <EffectsContentForm<AdminSponsor, AdminSponsorInput>
      {...props}
      path={PATH}
      texts={{
        create: 'Nowy sponsor',
        edit: 'Edycja sponsora',
        what: 'sponsora',
        conflict: 'Sponsor o takiej nazwie już jest wśród widocznych.',
        effectsLabel: 'Efekty umowy',
        emptyEffects:
          'Sponsor musi mieć co najmniej jeden efekt. Efekty tygodniowe trwają tyle, ile umowa.',
      }}
      kinds={SPONSOR_EFFECT_KINDS}
      minEffects={1}
      max={ADMIN_CONTENT_LIMITS.maxEffects}
      withRange
      statuses={statusOptions(statuses, namedStatuses(props.item))}
      toInput={({ name, description, odklejka, effects }) => ({
        name,
        description,
        odklejka,
        effects,
      })}
    />
  );
}

/** Sponsors a player may be offered a deal by (docs/10-admin-panel.md). */
export function SponsorsPage() {
  const { state, reload } = useContentList<AdminStatus>(
    ADMIN_CONTENT_PATHS.statuses,
  );
  const statuses = state.kind === 'ready' ? state.data.items : [];
  const statusName = (id: string) =>
    statuses.find((status) => status.id === id)?.name ?? 'nieznany status';

  return (
    <>
      {state.kind === 'error' && (
        <Alert
          severity="warning"
          sx={{ mb: 2 }}
          action={
            <Button color="inherit" size="small" onClick={reload}>
              Spróbuj ponownie
            </Button>
          }
        >
          Nie udało się wczytać statusów, więc wybór statusu do nadania jest
          niepełny.
        </Alert>
      )}
      <ContentScreen<AdminSponsor>
        title="Sponsorzy"
        intro="Sponsor składa graczowi ofertę w tygodniu sponsorskim, jeśli jego odklejka mieści się w zakresie sponsora. Umowa daje efekty od razu i co tydzień. Sponsora się nie usuwa, tylko ukrywa: ukryty nie składa już ofert."
        path={PATH}
        addLabel="Dodaj sponsora"
        searchLabel="Szukaj sponsora"
        emptyText="Lista jest pusta. Dodaj pierwszego sponsora."
        columns={[
          { header: 'Nazwa', render: ({ name }) => name },
          {
            header: 'Odklejka',
            render: ({ odklejka }) => `${odklejka.from} do ${odklejka.to}`,
          },
          {
            header: 'Efekty',
            render: ({ effects }) =>
              effects
                .map((effect) => describeEffect(effect, statusName))
                .join('; '),
          },
        ]}
        describe={({ name }) => `sponsora „${name}”`}
        searchText={({ name, description }) => `${name} ${description}`}
        remove={{
          question: ({ name }) =>
            `Ukryć sponsora „${name}”? Przestanie składać oferty. Umowy, które gracze już mają, działają dalej.`,
          refused: 'Nie można ukryć tego sponsora.',
        }}
        hiding={{
          isHidden: ({ hidden }) => hidden,
          restoreRefused:
            'Nie można przywrócić: jest już widoczny sponsor o tej nazwie. Zmień jedną z nazw.',
        }}
        renderForm={(props) => <SponsorForm {...props} statuses={statuses} />}
      />
    </>
  );
}
