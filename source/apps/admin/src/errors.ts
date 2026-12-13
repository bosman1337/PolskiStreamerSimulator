import type { ApiFailure } from '@pss/shared';
import { waitText } from './text';

/**
 * The one place that turns an API failure into a sentence for the person using
 * the panel. Forms add their own sentences for the codes they know (a wrong
 * password, say) and fall back to this for the rest.
 */
export function describeFailure(failure: ApiFailure): string {
  switch (failure.code) {
    case 'network':
      return 'Nie udało się połączyć z serwerem. Sprawdź połączenie i spróbuj ponownie.';
    case 'unauthorized':
      return 'Sesja wygasła. Zaloguj się ponownie.';
    case 'forbidden':
      return 'Nie masz uprawnień do tej operacji.';
    case 'not_found':
      return 'Nie znaleziono żądanych danych.';
    case 'invalid_credentials':
      return 'Nieprawidłowy login lub hasło.';
    case 'account_locked':
      return `Konto jest zablokowane po zbyt wielu nieudanych logowaniach. Spróbuj ponownie ${waitText(failure.retryAfterSeconds)}.`;
    case 'too_many_requests':
      return `Zbyt wiele prób. Spróbuj ponownie ${waitText(failure.retryAfterSeconds)}.`;
    case 'validation_failed':
      return 'Dane są nieprawidłowe. Sprawdź formularz.';
    case 'password_change_required':
      return 'Najpierw zmień hasło.';
    default:
      return 'Coś poszło nie tak po stronie serwera. Spróbuj ponownie za chwilę.';
  }
}
