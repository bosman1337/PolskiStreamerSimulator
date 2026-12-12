import { ThemeSwitcher } from './theme/ThemeSwitcher';
import { useHealth } from './useHealth';

export function App() {
  const health = useHealth();

  return (
    <main>
      <h1>Polski Streamer Simulator</h1>
      <ThemeSwitcher />
      {health.kind === 'loading' && (
        <p role="status">Sprawdzam połączenie z serwerem…</p>
      )}
      {health.kind === 'ok' && (
        <p role="status">
          Serwer działa. Wersja API: <strong>{health.version}</strong>
        </p>
      )}
      {health.kind === 'error' && (
        <p role="alert">Nie udało się połączyć z serwerem.</p>
      )}
    </main>
  );
}
