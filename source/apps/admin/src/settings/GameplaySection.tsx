import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import {
  ADMIN_SETTINGS_PATHS,
  type ApiResult,
  type GameplaySettingsVersion,
  type GameplaySettingsVersionList,
} from '@pss/shared';
import { useCallback, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { AsyncView } from '../ui/AsyncView';
import { useAsync } from '../ui/useAsync';
import { GameplayForm, type SaveOutcome } from './GameplayForm';
import { VersionsTable } from './VersionsTable';

interface Loaded {
  current: GameplaySettingsVersion;
  versions: GameplaySettingsVersion[];
}

/** What the screen says after a save, kept while the screen loads the new state. */
interface Notice {
  text: string;
  severity: 'success' | 'info' | 'warning';
}

function noticeFor(outcome: SaveOutcome): Notice {
  switch (outcome.kind) {
    case 'created':
      return {
        severity: 'success',
        text: `Zapisano jako wersję ${outcome.version}. Kariery w toku grają dalej na swojej wersji, a ranking nowych zaczyna się od zera.`,
      };
    case 'unchanged':
      return {
        severity: 'info',
        text: `Nic się nie zmieniło: te ustawienia są takie same jak w wersji ${outcome.version}, więc nie zapisano nowej.`,
      };
    case 'conflict':
      return {
        severity: 'warning',
        text: 'Ktoś zapisał w międzyczasie nowszą wersję, więc Twoje zmiany nie zostały zapisane. W formularzu jest teraz ta najnowsza: sprawdź ją i zmień jeszcze raz.',
      };
  }
}

/** The current gameplay settings as a form, and the list of the versions behind them. */
export function GameplaySection() {
  const { call } = useAuth();
  const [notice, setNotice] = useState<Notice | null>(null);
  // An older version put into the form; `id` makes the form start again for the same one.
  const [loadedFrom, setLoadedFrom] = useState<{
    id: number;
    version: GameplaySettingsVersion;
  } | null>(null);

  const load = useCallback(
    async (signal: AbortSignal): Promise<ApiResult<Loaded>> => {
      const [current, list] = await Promise.all([
        call<GameplaySettingsVersion>(ADMIN_SETTINGS_PATHS.gameplay, {
          signal,
        }),
        call<GameplaySettingsVersionList>(
          ADMIN_SETTINGS_PATHS.gameplayVersions,
          { signal },
        ),
      ]);
      if (!current.ok) return current;
      if (!list.ok) return list;
      return {
        ok: true,
        status: 200,
        data: { current: current.data, versions: list.data.items },
      };
    },
    [call],
  );
  const { state, reload } = useAsync(load);

  const saved = (outcome: SaveOutcome) => {
    setNotice(noticeFor(outcome));
    setLoadedFrom(null);
    reload();
  };

  return (
    <Stack spacing={3}>
      <Typography component="h2" variant="h5">
        Rozgrywka
      </Typography>
      <Typography>
        Każda zmiana tych ustawień zapisuje się jako nowa wersja. Wersji nie
        można edytować ani usuwać; starszą przywraca się, zapisując jej
        ustawienia jeszcze raz.
      </Typography>
      {notice && <Alert severity={notice.severity}>{notice.text}</Alert>}
      <AsyncView state={state} onRetry={reload}>
        {({ current, versions }) => (
          <>
            <Typography component="p">
              Bieżąca wersja: <strong>{current.version}</strong>, zapisana przez{' '}
              {current.createdBy}.
            </Typography>
            <GameplayForm
              key={`${current.version}:${loadedFrom?.id ?? 0}`}
              basedOnVersion={current.version}
              initial={loadedFrom?.version.settings ?? current.settings}
              restoredFrom={loadedFrom?.version.version ?? null}
              onSaved={saved}
            />
            <Typography component="h3" variant="h6">
              Wersje
            </Typography>
            <VersionsTable
              versions={versions}
              onUse={(version) => {
                setNotice(null);
                setLoadedFrom((old) => ({ id: (old?.id ?? 0) + 1, version }));
              }}
            />
          </>
        )}
      </AsyncView>
    </Stack>
  );
}
