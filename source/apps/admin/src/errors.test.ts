import type { ApiFailure } from '@pss/shared';
import { describe, expect, it } from 'vitest';
import { describeFailure } from './errors';

function failure(
  code: ApiFailure['code'],
  retryAfterSeconds?: number,
): ApiFailure {
  return {
    ok: false,
    status: 0,
    code,
    ...(retryAfterSeconds === undefined ? {} : { retryAfterSeconds }),
  };
}

describe('describeFailure', () => {
  it.each([
    ['network', 'Nie udało się połączyć z serwerem'],
    ['unauthorized', 'Sesja wygasła'],
    ['forbidden', 'Nie masz uprawnień'],
    ['not_found', 'Nie znaleziono'],
    ['invalid_credentials', 'Nieprawidłowy login lub hasło'],
    ['validation_failed', 'Dane są nieprawidłowe'],
    ['password_change_required', 'Najpierw zmień hasło'],
    ['internal_error', 'Coś poszło nie tak'],
  ] as const)('explains %s in Polish', (code, start) => {
    expect(describeFailure(failure(code))).toContain(start);
  });

  it('says how long a locked account has to wait', () => {
    expect(describeFailure(failure('account_locked', 900))).toContain(
      'za 15 minut',
    );
  });

  it('says how long to wait after too many calls, or "soon" when unknown', () => {
    expect(describeFailure(failure('too_many_requests', 60))).toContain(
      'za minutę',
    );
    expect(describeFailure(failure('too_many_requests'))).toContain(
      'za chwilę',
    );
  });
});
