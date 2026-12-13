import { describe, expect, it, vi } from 'vitest';
import { ApiException } from '../errors/api-error.js';
import { runCareerCall } from './career-call.js';
import { CareerMovedOn, type CareerPosition } from './step-protocol.js';
import type { StepCall, StoredStep } from './step-record.js';

// `runCareerCall` is the one way an endpoint takes a call: read, judge, run, and after a lost
// race read again and judge once more. A double click must get the state, not a 409.

const SITUATION = {
  kind: 'situation',
  extra: false,
  situation: { id: 's', text: 't', choices: [] },
  cast: {},
  chat: [],
} as const satisfies StoredStep;
const BETWEEN = {
  kind: 'betweenStreams',
  settlement: {} as never,
} as const satisfies StoredStep;

const GO: StepCall = { name: 'choice', revision: 4, args: { choiceId: 'go' } };
const STAY: StepCall = {
  name: 'choice',
  revision: 4,
  args: { choiceId: 'stay' },
};

const before: CareerPosition = {
  revision: 4,
  envelope: { step: SITUATION, madeBy: null },
};
/** The career after a call of `by` moved it on. */
const after = (by: StepCall): CareerPosition => ({
  revision: 5,
  envelope: { step: BETWEEN, madeBy: by },
});

/** Reads the given positions in turn; the last one stays. */
function reads(...positions: CareerPosition[]) {
  let index = 0;
  return vi.fn(async () => positions[Math.min(index++, positions.length - 1)]!);
}

function conflictOf(promise: Promise<unknown>) {
  return promise.then(
    () => {
      throw new Error('expected a conflict');
    },
    (error: unknown) => error,
  );
}

describe('runCareerCall', () => {
  it('runs a call made from the current revision and gives what the work gave', async () => {
    const read = reads(before);
    const run = vi.fn(async () => 'done');

    const result = await runCareerCall({
      call: GO,
      fits: ['situation'],
      read,
      run,
    });

    expect(result).toEqual({ ran: true, result: 'done' });
    expect(run).toHaveBeenCalledExactlyOnceWith(before);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('does not run a repeat of the call that made the current step, and gives the state', async () => {
    const current = after(GO);
    const run = vi.fn(async () => 'done');

    const result = await runCareerCall({
      call: GO,
      fits: ['situation'],
      read: reads(current),
      run,
    });

    expect(result).toEqual({ ran: false, career: current });
    expect(run).not.toHaveBeenCalled();
  });

  it('is a 409 for a call from another revision that is no repeat, without running', async () => {
    const run = vi.fn(async () => 'done');

    const error = await conflictOf(
      runCareerCall({
        call: STAY,
        fits: ['situation'],
        read: reads(after(GO)),
        run,
      }),
    );

    expect(error).toBeInstanceOf(ApiException);
    expect((error as ApiException).getStatus()).toBe(409);
    expect(run).not.toHaveBeenCalled();
  });

  it('is a 409 for a step the endpoint does not act on', async () => {
    const error = await conflictOf(
      runCareerCall({
        call: GO,
        fits: ['betweenStreams'],
        read: reads(before),
        run: async () => 'done',
      }),
    );
    expect((error as ApiException).getStatus()).toBe(409);
  });

  describe('when the work loses a race', () => {
    const lost = async () => {
      throw new CareerMovedOn();
    };

    it('gives the state when the call that won is this very call (a double click)', async () => {
      const winner = after(GO);

      const result = await runCareerCall({
        call: GO,
        fits: ['situation'],
        read: reads(before, winner),
        run: lost,
      });

      expect(result).toEqual({ ran: false, career: winner });
    });

    it('is a 409 when the call that won is another one', async () => {
      const error = await conflictOf(
        runCareerCall({
          call: STAY,
          fits: ['situation'],
          read: reads(before, after(GO)),
          run: lost,
        }),
      );

      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).getStatus()).toBe(409);
    });

    it('looks again once, not in a loop', async () => {
      const read = reads(before, after(GO));
      const run = vi.fn(lost);

      await runCareerCall({ call: GO, fits: ['situation'], read, run });

      expect(read).toHaveBeenCalledTimes(2);
      expect(run).toHaveBeenCalledTimes(1);
    });

    it('keeps the error when the career did not move after all', async () => {
      const error = await conflictOf(
        runCareerCall({
          call: GO,
          fits: ['situation'],
          read: reads(before, before),
          run: lost,
        }),
      );

      expect(error).toBeInstanceOf(CareerMovedOn);
    });
  });

  it('passes on any other error of the work, without looking again', async () => {
    const read = reads(before);

    await expect(
      runCareerCall({
        call: GO,
        fits: ['situation'],
        read,
        run: async () => {
          throw new TypeError('a bug');
        },
      }),
    ).rejects.toThrow(TypeError);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('does not take a plain 409 of the work for a lost race', async () => {
    const read = reads(before);
    const refused = new ApiException(409, 'conflict', 'no');

    await expect(
      runCareerCall({
        call: GO,
        fits: ['situation'],
        read,
        run: async () => {
          throw refused;
        },
      }),
    ).rejects.toBe(refused);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
