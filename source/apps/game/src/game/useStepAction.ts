import type { ApiFailure, CareerView } from '@pss/shared';
import { useCallback, useRef, useState } from 'react';
import { useGame } from './useGame';

/** Words for a call that did not go through; a screen may say more for 422. */
function problemText(failure: ApiFailure, unprocessable?: string): string {
  switch (failure.code) {
    case 'network':
      return 'Nie udało się połączyć z serwerem. Spróbuj ponownie.';
    case 'too_many_requests':
      return 'Za dużo prób. Spróbuj za chwilę.';
    case 'unprocessable':
      return (
        unprocessable ?? 'Tego nie da się teraz zrobić. Wybierz coś innego.'
      );
    default:
      return 'Coś poszło nie tak. Spróbuj ponownie.';
  }
}

/**
 * The call that moves a career on from its pending step (a choice, "continue", a
 * purchase): it sends the revision the screen was drawn from, and takes the career the
 * API answers with, so the screen follows the new step. While a call runs, a second
 * one is not sent (a double click). A call that repeats the last accepted one gets the
 * same answer, so a lost answer costs nothing. A step that is no longer the current
 * one (409, e.g. in another tab) is not an error: the current career is loaded again.
 *
 * An answer that comes back after streamer-friendly mode was switched is dropped: it was
 * made for the other mode, and the career is already being loaded again for this one.
 *
 * `run` says whether the call was accepted. `problemCode` is the code of the failure that
 * `problem` words (`validation_failed` for a body the API refused), so a screen can put
 * that one next to its field.
 */
export function useStepAction(
  career: CareerView,
  /** What 422 means on this screen, when "cannot be done now" is too vague. */
  unprocessable?: string,
) {
  const { call, setCareer, reload, streamerMode, streamerModeNow } = useGame();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [problemCode, setProblemCode] = useState<ApiFailure['code'] | null>(
    null,
  );
  const busy = useRef(false);
  const { revision } = career;

  const run = useCallback(
    async (path: string, body: object = {}): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      const maskedAtCall = streamerMode;
      setPending(true);
      setProblem(null);
      setProblemCode(null);
      const result = await call<CareerView>(path, {
        method: 'POST',
        body: { revision, ...body },
      });
      busy.current = false;
      setPending(false);
      if (result.ok) {
        if (streamerModeNow() === maskedAtCall) setCareer(result.data);
        return true;
      }
      if (result.code === 'conflict') reload();
      else {
        setProblem(problemText(result, unprocessable));
        setProblemCode(result.code);
      }
      return false;
    },
    [
      call,
      revision,
      setCareer,
      reload,
      streamerMode,
      streamerModeNow,
      unprocessable,
    ],
  );

  return { run, pending, problem, problemCode };
}
