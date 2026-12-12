import { GameProvider } from './game/GameProvider';
import { GameScreen } from './game/GameScreen';
import { ThemeSwitcher } from './theme/ThemeSwitcher';

export function App() {
  return (
    <GameProvider>
      <main>
        <h1>Polski Streamer Simulator</h1>
        <ThemeSwitcher />
        <GameScreen />
      </main>
    </GameProvider>
  );
}
