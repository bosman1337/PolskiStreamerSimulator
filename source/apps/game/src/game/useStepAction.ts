import type { ApiFailure, CareerView } from '@pss/shared';
import { useCallback, useRef, useState } from 'react';
import { useGame } from './useGame';

/** What the player is told when a call to move the career on did not go through. */
function problemText(failure: ApiFailure): string {
  switch (failure.code) {
    case 'network':
      return 'Nie udało się połączyć z serwerem. Spróbuj ponownie.';
    case 'too_many_requests':
      return 'Za dużo prób. Spróbuj za chwilę.';
    case 'unprocessable':
      return 'Tego nie da się teraz zrobić. Wybierz coś innego.';
    default:
      return 'Coś poszło nie tak. Spróbuj ponownie.';
  }
}

/**
 * The call that moves a career on from its pending step (a choice, "continue"): it
 * sends the revision the screen was drawn from, and takes the career the API answers
 * with, so the screen follows the new step. While a call runs, a second one is not
 * sent (a double click). A call that repeats the last accepted one gets the same
 * answer, so a lost answer costs nothing. A step that is no longer the current one
 * (409, e.g. in another tab) is not an error: the current career is loaded again.
 */
export function useStepAction(career: CareerView) {
  const { call, setCareer, reload } = useGame();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const busy = useRef(false);
  const { revision } = career;

  const run = useCallback(
    async (path: string, body: object = {}) => {
      if (busy.current) return;
      busy.current = true;
      setPending(true);
      setProblem(null);
      const result = await call<CareerView>(path, {
        method: 'POST',
        body: { revision, ...body },
      });
      busy.current = false;
      setPending(false);
      if (result.ok) setCareer(result.data);
      else if (result.code === 'conflict') reload();
      else setProblem(problemText(result));
    },
    [call, revision, setCareer, reload],
  );

  return { run, pending, problem };
}
