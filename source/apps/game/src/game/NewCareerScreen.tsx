import {
  GAME_API_PATHS,
  GENDERS,
  type CreateCareerRequest,
  type CreateCareerResponse,
  type Gender,
  type GameConfig,
  type NicknameResponse,
} from '@pss/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, OptionCard, OptionGroup, Panel, TextField } from '../ui';
import { nicknameProblem } from './nickname';
import { ScreenTitle } from './ScreenTitle';
import {
  defaultStartingPointId,
  describeStartingPoint,
} from './starting-points';
import { useGame } from './useGame';

const GENDER_LABELS: Record<Gender, string> = {
  male: 'Streamer',
  female: 'Streamerka',
};

type ConfigState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ready'; config: GameConfig };

export type NewCareerScreenProps = {
  onBack: () => void;
  /** The career was created; its token is kept and the career is being loaded. */
  onStarted: () => void;
  focusTitle?: boolean;
};

/**
 * Starting a career: a nickname (typed or drawn), the gender and the starting point.
 * `POST /api/careers` answers with the token only; the game keeps it and loads the
 * career like it does after a reload.
 */
export function NewCareerScreen({
  onBack,
  onStarted,
  focusTitle,
}: NewCareerScreenProps) {
  const { call, startCareer, state } = useGame();
  const [config, setConfig] = useState<ConfigState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [nickname, setNickname] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [startingPointId, setStartingPointId] = useState('');
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [drawProblem, setDrawProblem] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void (async () => {
      const loaded = await call<GameConfig>(GAME_API_PATHS.config, { signal });
      if (signal.aborted) return;
      if (!loaded.ok) {
        setConfig({ kind: 'error' });
        return;
      }
      setConfig({ kind: 'ready', config: loaded.data });
      setStartingPointId(
        (chosen) =>
          chosen || defaultStartingPointId(loaded.data.startingPoints),
      );
      // A first nickname to start from; the player may type their own instead.
      const drawn = await call<NicknameResponse>(GAME_API_PATHS.nickname, {
        signal,
      });
      if (signal.aborted) return;
      if (drawn.ok) setNickname((typed) => typed || drawn.data.nickname);
    })();
    return () => controller.abort();
  }, [call, attempt]);

  function retry() {
    setConfig({ kind: 'loading' });
    setAttempt((count) => count + 1);
  }

  async function draw() {
    setDrawProblem(null);
    const drawn = await call<NicknameResponse>(GAME_API_PATHS.nickname);
    if (drawn.ok) {
      setNickname(drawn.data.nickname);
      setNicknameError(null);
    } else {
      setDrawProblem('Nie udało się wylosować ksywki. Wpisz własną.');
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (config.kind !== 'ready') return;
    const { nicknameMinLength, nicknameMaxLength } = config.config;
    const problem = nicknameProblem(
      nickname,
      nicknameMinLength,
      nicknameMaxLength,
    );
    setNicknameError(problem);
    setSubmitError(null);
    if (problem !== null) return;

    setSubmitting(true);
    const body: CreateCareerRequest = { nickname, gender, startingPointId };
    const result = await call<CreateCareerResponse>(GAME_API_PATHS.careers, {
      method: 'POST',
      body,
    });
    setSubmitting(false);
    if (result.ok) {
      startCareer(result.data.token);
      onStarted();
    } else if (result.details?.some(({ path }) => path === 'nickname')) {
      setNicknameError(
        'Serwer nie przyjął tej ksywki. Zmień ją i spróbuj ponownie.',
      );
    } else if (result.code === 'network') {
      setSubmitError('Nie udało się połączyć z serwerem. Spróbuj ponownie.');
    } else if (result.code === 'too_many_requests') {
      setSubmitError('Za dużo prób. Spróbuj za chwilę.');
    } else {
      setSubmitError('Nie udało się rozpocząć kariery. Spróbuj ponownie.');
    }
  }

  return (
    <section className="pss-screen" aria-labelledby="new-career-title">
      <header className="pss-topbar">
        <ScreenTitle id="new-career-title" focus={focusTitle}>
          Nowa kariera
        </ScreenTitle>
      </header>
      {config.kind === 'loading' && (
        <Panel>
          <p role="status">Wczytuję ustawienia gry…</p>
        </Panel>
      )}
      {config.kind === 'error' && (
        <Panel className="pss-stack">
          <p role="alert">Nie udało się połączyć z serwerem.</p>
          <Button onClick={retry}>Spróbuj ponownie</Button>
        </Panel>
      )}
      {config.kind === 'ready' && (
        <form className="pss-screen" onSubmit={(event) => void submit(event)}>
          {state.kind === 'ready' && (
            <p className="pss-note">
              Masz rozpoczętą karierę. Nowa kariera ją zastąpi.
            </p>
          )}
          <Panel className="pss-stack">
            <TextField
              label="Ksywka"
              value={nickname}
              onValueChange={setNickname}
              hint="Wpisz własną albo wylosuj."
              {...(nicknameError ? { error: nicknameError } : {})}
              autoComplete="off"
              spellCheck={false}
            />
            <Button variant="quiet" onClick={() => void draw()}>
              Wylosuj ksywkę
            </Button>
            {drawProblem && (
              <p role="alert" className="pss-error">
                <strong>Błąd:</strong> {drawProblem}
              </p>
            )}
            <OptionGroup
              legend="Płeć"
              inline
              value={gender}
              onValueChange={(value) => {
                const chosen = GENDERS.find((option) => option === value);
                if (chosen) setGender(chosen);
              }}
            >
              {GENDERS.map((option) => (
                <OptionCard
                  key={option}
                  value={option}
                  title={GENDER_LABELS[option]}
                />
              ))}
            </OptionGroup>
          </Panel>
          <Panel className="pss-stack">
            <OptionGroup
              legend="Punkt startu"
              value={startingPointId}
              onValueChange={setStartingPointId}
            >
              {config.config.startingPoints.map((point) => (
                <OptionCard
                  key={point.id}
                  value={point.id}
                  title={point.name}
                  description={describeStartingPoint(
                    point,
                    config.config.startingPoints,
                  )}
                />
              ))}
            </OptionGroup>
            {submitError && (
              <p role="alert" className="pss-error">
                <strong>Błąd:</strong> {submitError}
              </p>
            )}
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Zaczynam…' : 'Zaczynam karierę'}
            </Button>
          </Panel>
        </form>
      )}
      <Button variant="quiet" onClick={onBack}>
        Wróć do menu
      </Button>
    </section>
  );
}
