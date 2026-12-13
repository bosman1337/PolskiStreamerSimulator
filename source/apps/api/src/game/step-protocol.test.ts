import { describe, expect, it } from 'vitest';
import { ApiException } from '../errors/api-error.js';
import {
  CareerMovedOn,
  conflict,
  isSameCall,
  judgeCall,
  type CareerPosition,
} from './step-protocol.js';
import type { StepCall, StoredStep } from './step-record.js';

// The protocol of docs/08-tech.md: run a call made from the current revision on a step it fits,
// answer a repeat of the last call with the current state, and refuse everything else (409).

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

function career(
  revision: number,
  step: StoredStep,
  madeBy: StepCall | null = null,
): CareerPosition {
  return { revision, envelope: { step, madeBy } };
}

const choice = (revision: number, choiceId = 'go'): StepCall => ({
  name: 'choice',
  revision,
  args: { choiceId },
});
const purchase = (revision: number, item = 'camera'): StepCall => ({
  name: 'purchase',
  revision,
  args: { item },
});

function conflictOf(action: () => unknown) {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(ApiException);
    return error as ApiException;
  }
  throw new Error('the call was not refused');
}

describe('judgeCall', () => {
  it('runs a call made from the current revision on a step it fits', () => {
    expect(judgeCall(career(3, SITUATION), choice(3), ['situation'])).toBe(
      'run',
    );
  });

  it('runs a call on any of the kinds its endpoint acts on', () => {
    expect(judgeCall(career(3, BETWEEN), purchase(3), ['betweenStreams'])).toBe(
      'run',
    );
  });

  it('refuses a call made from an older revision with 409 conflict', () => {
    const error = conflictOf(() =>
      judgeCall(career(4, SITUATION), choice(3), ['situation']),
    );
    expect(error.getStatus()).toBe(409);
    expect(error.code).toBe('conflict');
  });

  it('refuses a call made from a revision the career has not reached', () => {
    expect(
      conflictOf(() =>
        judgeCall(career(3, SITUATION), choice(4), ['situation']),
      ).code,
    ).toBe('conflict');
  });

  it('refuses a call that does not fit the pending step, whatever its revision', () => {
    expect(
      conflictOf(() => judgeCall(career(3, BETWEEN), choice(3), ['situation']))
        .code,
    ).toBe('conflict');
  });

  describe('a repeat of the last accepted call', () => {
    const made = choice(2);
    const after = career(3, BETWEEN, made);

    it('is answered with the current state, not run again', () => {
      expect(judgeCall(after, choice(2), ['situation'])).toBe('repeat');
    });

    it('is told apart from a call that only looks alike', () => {
      // Another choice from the same revision, another endpoint, another revision.
      expect(() => judgeCall(after, choice(2, 'other'), ['situation'])).toThrow(
        ApiException,
      );
      expect(() => judgeCall(after, purchase(2), ['betweenStreams'])).toThrow(
        ApiException,
      );
      expect(() => judgeCall(after, choice(1), ['situation'])).toThrow(
        ApiException,
      );
    });

    it('is refused once the career has moved on again', () => {
      const later = career(4, SITUATION, choice(3, 'go'));
      expect(() => judgeCall(later, choice(2), ['situation'])).toThrow(
        ApiException,
      );
    });

    it('is refused for the first step, which no call made', () => {
      expect(() =>
        judgeCall(career(1, SITUATION, null), choice(0), ['situation']),
      ).toThrow(ApiException);
    });

    it('treats two purchases of one item as two calls: the second is made from the next revision', () => {
      const first = purchase(5);
      const state = career(6, BETWEEN, first);
      // The second purchase of the camera is made from revision 6 and is run.
      expect(judgeCall(state, purchase(6), ['betweenStreams'])).toBe('run');
      // A repeat of the first is not the second.
      expect(judgeCall(state, purchase(5), ['betweenStreams'])).toBe('repeat');
    });
  });
});

describe('isSameCall', () => {
  it('compares the endpoint, the revision and the values, in any order of the values', () => {
    const a: StepCall = {
      name: 'purchase',
      revision: 1,
      args: { x: 1, y: 'b' },
    };
    expect(isSameCall(a, { ...a, args: { y: 'b', x: 1 } })).toBe(true);
    expect(isSameCall(a, { ...a, args: { x: 1 } })).toBe(false);
    expect(isSameCall(a, { ...a, args: { x: 1, y: 'b', z: true } })).toBe(
      false,
    );
    expect(isSameCall(a, { ...a, args: { x: 2, y: 'b' } })).toBe(false);
    expect(isSameCall(a, { ...a, revision: 2 })).toBe(false);
    expect(isSameCall(a, { ...a, name: 'choice' })).toBe(false);
  });
});

describe('the two 409 errors', () => {
  it('answer alike, but only a lost race is a CareerMovedOn', () => {
    const other = conflict();
    const lost = new CareerMovedOn();

    expect(lost).toBeInstanceOf(ApiException);
    expect(lost.getStatus()).toBe(409);
    expect(lost.code).toBe('conflict');
    expect(lost.message).toBe(other.message);
    expect(other).not.toBeInstanceOf(CareerMovedOn);
  });
});
