import type { ApiFailure } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { saveProblem } from './saveProblem';

const TEXTS = {
  fields: {
    name: 'Zła nazwa.',
    effects: 'Zła lista.',
    'effects.*': 'Zły efekt.',
    'effects.*.statusId': 'Zły status.',
  },
  conflict: 'Już jest.',
};

function invalid(...paths: string[]): ApiFailure {
  return {
    ok: false,
    status: 400,
    code: 'validation_failed',
    details: paths.map((path) => ({ path, message: 'x' })),
  };
}

describe('saveProblem', () => {
  it('says what a conflict means for the kind of content', () => {
    expect(
      saveProblem({ ok: false, status: 409, code: 'conflict' }, TEXTS),
    ).toEqual({ fields: {}, form: 'Już jest.' });
  });

  it('finds the sentence by the path, by any row of a list, or by the name', () => {
    expect(
      saveProblem(
        invalid(
          'name',
          'effects.2.statusId',
          'effects.1.percent',
          'effects',
          'other',
        ),
        TEXTS,
      ),
    ).toEqual({
      fields: {
        name: 'Zła nazwa.',
        'effects.2.statusId': 'Zły status.',
        'effects.1.percent': 'Zły efekt.',
        effects: 'Zła lista.',
        other: 'Ta wartość jest nieprawidłowa.',
      },
      form: null,
    });
  });

  it('speaks about the whole form when the API names no field', () => {
    expect(saveProblem(invalid(), TEXTS).form).toBe(
      'Dane są nieprawidłowe. Sprawdź formularz.',
    );
  });
});
