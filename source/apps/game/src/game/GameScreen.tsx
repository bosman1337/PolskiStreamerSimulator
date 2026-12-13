import { Button, Panel } from '../ui';
import { StepScreen } from './StepScreen';
import { useGame } from './useGame';

/** What the player sees: waiting, the connection error with a retry, or the step. */
export function GameScreen({
  onNewCareer,
  onRanking,
}: {
  /** "Play again" on the summary of a career. */
  onNewCareer?: () => void;
  /**
   * The ranking, from the summary once the career is in it: the table of the settings
   * version the career played on, which may no longer be the current one.
   */
  onRanking?: (settingsVersion: number) => void;
}) {
  const { state, reload } = useGame();

  switch (state.kind) {
    case 'loading':
      return (
        <Panel>
          <p role="status">Wczytuję karierę…</p>
        </Panel>
      );
    case 'error':
      return (
        <Panel>
          <p role="alert">Nie udało się połączyć z serwerem.</p>
          <Button onClick={reload}>Spróbuj ponownie</Button>
        </Panel>
      );
    case 'none':
      // The main menu (GAME-4) starts a career from here.
      return (
        <Panel>
          <p>Nie masz rozpoczętej kariery.</p>
        </Panel>
      );
    case 'ready':
      return (
        <StepScreen
          career={state.career}
          {...(onNewCareer ? { onNewCareer } : {})}
          {...(onRanking ? { onRanking } : {})}
        />
      );
  }
}
