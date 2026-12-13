import { GameApp } from './game/GameApp';
import { GameProvider } from './game/GameProvider';

export function App() {
  return (
    <GameProvider>
      <main className="pss-game">
        <h1 className="pss-logo">Polski Streamer Simulator</h1>
        <GameApp />
      </main>
    </GameProvider>
  );
}
