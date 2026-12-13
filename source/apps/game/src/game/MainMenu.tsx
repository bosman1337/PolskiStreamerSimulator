import { Button, Panel, StreamWindow } from '../ui';
import { ScreenTitle } from './ScreenTitle';
import { useGame } from './useGame';

export type MainMenuProps = {
  onContinue: () => void;
  onNewCareer: () => void;
  onSettings: () => void;
  onRanking: () => void;
  focusTitle?: boolean;
};

/**
 * The main menu: continue (while the server keeps a career: one in progress, or an ended
 * one, whose summary can still be opened and sent to the ranking), a new career, the
 * ranking and settings. The career is loaded in the background, so the menu is there at once and
 * says what it is waiting for or what went wrong.
 */
export function MainMenu({
  onContinue,
  onNewCareer,
  onSettings,
  onRanking,
  focusTitle,
}: MainMenuProps) {
  const { state, reload } = useGame();

  return (
    <section className="pss-screen" aria-labelledby="menu-title">
      <header className="pss-brand">
        <ScreenTitle id="menu-title" focus={focusTitle}>
          Menu główne
        </ScreenTitle>
        <p>Rok z życia streamera. Ty decydujesz, kość ocenia.</p>
      </header>
      <StreamWindow offline>
        Stream offline.
        <br />
        Streamer śpi do 14:00.
      </StreamWindow>
      {state.kind === 'loading' && (
        <p role="status" className="pss-note">
          Wczytuję karierę…
        </p>
      )}
      {state.kind === 'error' && (
        <Panel className="pss-stack">
          <p role="alert">Nie udało się połączyć z serwerem.</p>
          <Button variant="quiet" onClick={reload}>
            Spróbuj ponownie
          </Button>
        </Panel>
      )}
      <nav aria-label="Menu" className="pss-panel pss-menu">
        {state.kind === 'ready' && (
          <Button onClick={onContinue}>
            {state.career.step.kind === 'summary'
              ? 'Wróć do podsumowania kariery'
              : `Kontynuuj karierę, tydzień ${state.career.week}`}
          </Button>
        )}
        <Button
          variant={state.kind === 'ready' ? 'quiet' : 'primary'}
          onClick={onNewCareer}
        >
          Nowa kariera
        </Button>
        <Button variant="quiet" onClick={onRanking}>
          Ranking
        </Button>
        <Button variant="quiet" onClick={onSettings}>
          Ustawienia
        </Button>
      </nav>
    </section>
  );
}
