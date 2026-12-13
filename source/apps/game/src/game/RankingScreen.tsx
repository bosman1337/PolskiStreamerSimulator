import {
  GAME_API_PATHS,
  type RankingRow,
  type RankingTable,
} from '@pss/shared';
import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import { Button, DataTable, Panel, type Column } from '../ui';
import { formatNumber } from './format';
import { ScreenTitle } from './ScreenTitle';
import { useGame } from './useGame';

type TableState =
  | { kind: 'loading' }
  | { kind: 'error' }
  /** The version asked for has no table (404). */
  | { kind: 'missing' }
  | { kind: 'ready'; table: RankingTable };

export type RankingScreenProps = {
  onBack: () => void;
  /** The table to open; the current one when not given. */
  settingsVersion?: number;
  focusTitle?: boolean;
};

/**
 * The ranking: the best careers of one settings version, the current one first and the
 * archives of the earlier ones a choice away. The player's own entry is marked in words as
 * well as by its frame. The API masks the nicks in streamer-friendly mode.
 */
export function RankingScreen({
  onBack,
  settingsVersion,
  focusTitle,
}: RankingScreenProps) {
  const { call } = useGame();
  const [version, setVersion] = useState<number | null>(
    settingsVersion ?? null,
  );
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<TableState>({ kind: 'loading' });
  const versionId = useId();
  // The choice of a table unmounts the selector while the table loads: the focus is put back.
  const refocusChoice = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const query = version === null ? '' : `?settingsVersion=${version}`;
    void (async () => {
      const result = await call<RankingTable>(
        `${GAME_API_PATHS.ranking}${query}`,
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      if (result.ok) setState({ kind: 'ready', table: result.data });
      else if (result.code === 'not_found') setState({ kind: 'missing' });
      else setState({ kind: 'error' });
    })();
    return () => controller.abort();
  }, [call, version, attempt]);

  function load(next: number | null) {
    setState({ kind: 'loading' });
    setVersion(next);
    setAttempt((count) => count + 1);
  }

  return (
    <section className="pss-screen" aria-labelledby="ranking-title">
      <header className="pss-topbar">
        <ScreenTitle id="ranking-title" focus={focusTitle}>
          Ranking
        </ScreenTitle>
      </header>
      {state.kind === 'loading' && (
        <p role="status" className="pss-note">
          Wczytuję ranking…
        </p>
      )}
      {state.kind === 'error' && (
        <Panel className="pss-stack">
          <p role="alert">Nie udało się wczytać rankingu.</p>
          <Button variant="quiet" onClick={() => load(version)}>
            Spróbuj ponownie
          </Button>
        </Panel>
      )}
      {state.kind === 'missing' && (
        <Panel className="pss-stack">
          <p role="alert">
            Tej tabeli nie ma w rankingu. Mogła zniknąć, kiedy ją oglądałeś.
          </p>
          <Button
            variant="quiet"
            ref={(element) => {
              if (element && refocusChoice.current) {
                refocusChoice.current = false;
                element.focus();
              }
            }}
            onClick={() => load(null)}
          >
            Pokaż aktualny ranking
          </Button>
        </Panel>
      )}
      {state.kind === 'ready' && (
        <RankingPanel
          table={state.table}
          versionId={versionId}
          refocusChoiceRef={refocusChoice}
          onVersion={(next) => {
            refocusChoice.current = true;
            load(next);
          }}
        />
      )}
      <Button variant="quiet" onClick={onBack}>
        Wróć do menu
      </Button>
    </section>
  );
}

const COLUMNS = (ownEntryId: string | null): Column<RankingRow>[] => [
  {
    key: 'position',
    header: 'Miejsce',
    cell: ({ position }) => formatNumber(position),
  },
  {
    key: 'nick',
    header: 'Streamer i punkt startu',
    cell: ({ nick, entryId, startingPoint }) => (
      <>
        {nick}
        {entryId === ownEntryId && ' (to ty)'}
        <small className="pss-table-note">{startingPoint.name}</small>
      </>
    ),
  },
  {
    key: 'score',
    header: 'Wynik',
    cell: ({ score }) => formatNumber(score),
    align: 'end',
  },
];

function RankingPanel({
  table,
  versionId,
  refocusChoiceRef,
  onVersion,
}: {
  table: RankingTable;
  versionId: string;
  refocusChoiceRef: RefObject<boolean>;
  onVersion: (version: number | null) => void;
}) {
  const { rows, ownEntryId, versions, current, settingsVersion } = table;
  const ownVisible = rows.some(({ entryId }) => entryId === ownEntryId);

  return (
    <Panel>
      {versions.length > 1 && (
        <div className="pss-field">
          <label htmlFor={versionId}>Tabela</label>
          <select
            id={versionId}
            ref={(element) => {
              if (element && refocusChoiceRef.current) {
                refocusChoiceRef.current = false;
                element.focus();
              }
            }}
            className="pss-text-input"
            value={settingsVersion}
            onChange={(event) =>
              onVersion(
                Number(event.target.value) === versions[0]
                  ? null
                  : Number(event.target.value),
              )
            }
          >
            {versions.map((version, index) => (
              <option key={version} value={version}>
                {index === 0
                  ? `Aktualna, wersja ustawień ${version}`
                  : `Archiwum, wersja ustawień ${version}`}
              </option>
            ))}
          </select>
        </div>
      )}
      <h3 className="pss-panel-title">
        {current
          ? `Najlepsze kariery, ${rows.length}`
          : `Archiwum, wersja ustawień ${settingsVersion}`}
      </h3>
      <DataTable
        caption={`Ranking, wersja ustawień ${settingsVersion}`}
        columns={COLUMNS(ownEntryId)}
        rows={rows}
        rowKey={({ entryId }) => entryId}
        isOwn={({ entryId }) => entryId === ownEntryId}
        emptyText="Nikt jeszcze nie zapisał swojej kariery. Możesz być pierwszy."
      />
      {ownEntryId !== null && !ownVisible && (
        <p className="pss-hint">
          Twój wpis jest dalej, poza tą listą. Miejsce widać na podsumowaniu
          kariery.
        </p>
      )}
    </Panel>
  );
}
