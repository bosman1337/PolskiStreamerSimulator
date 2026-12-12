import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useCallback, useRef } from 'react';
import type { ApiResult } from '@pss/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoA11yViolations } from '../test/axe';
import { AsyncView } from './AsyncView';
import { useAsync } from './useAsync';

afterEach(cleanup);

function Probe({ answers }: { answers: ApiResult<string>[] }) {
  const asked = useRef(0);
  const load = useCallback(() => {
    const answer = answers[Math.min(asked.current, answers.length - 1)];
    asked.current += 1;
    return Promise.resolve(answer as ApiResult<string>);
  }, [answers]);
  const { state, reload } = useAsync(load);
  return (
    <AsyncView state={state} onRetry={reload}>
      {(text) => <p>Dane: {text}</p>}
    </AsyncView>
  );
}

const READY: ApiResult<string> = { ok: true, status: 200, data: 'tak' };
const FAILED: ApiResult<string> = { ok: false, status: 0, code: 'network' };

describe('AsyncView with useAsync', () => {
  it('shows a waiting status, then the data', async () => {
    render(<Probe answers={[READY]} />);

    expect(screen.getByRole('status').textContent).toContain('Ładowanie');
    expect(await screen.findByText('Dane: tak')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows the error with a retry button, and loads again on retry', async () => {
    const user = userEvent.setup({ delay: null });
    const answers = [FAILED, READY];
    const { container } = render(<Probe answers={answers} />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Nie udało się połączyć z serwerem');
    await expectNoA11yViolations(container);

    await user.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }));

    expect(await screen.findByText('Dane: tak')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
