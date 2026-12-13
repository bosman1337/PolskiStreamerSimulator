import type { ApiFailure } from '@pss/shared';
import { describeFailure } from '../errors';

/** What a form shows after a failed save: a sentence per field, and one for the form. */
export interface SaveProblem {
  /** By the path of the field in the request, e.g. `text` or `effects.0.percent`. */
  fields: Record<string, string>;
  /** About the whole form: a conflict, a lost connection, an expired session. */
  form: string | null;
}

export interface SaveProblemTexts {
  /**
   * What is wrong with a field, by its path, or by the path with "*" for any row of a
   * list (`effects.*.statusId`), or by its name (the first part of the path); `effects.*`
   * stands for any field of a row, `effects` for the list itself.
   */
  fields: Record<string, string>;
  /** What 409 means for this kind of content ("Taka fraza już jest."). */
  conflict: string;
}

const UNKNOWN_FIELD = 'Ta wartość jest nieprawidłowa.';

/**
 * Turns a failed save into sentences in Polish. The API answers in English and never
 * repeats what was typed, so the panel says what is wrong from the path of the field
 * and from what it knows about the kind of content.
 */
export function saveProblem(
  failure: ApiFailure,
  texts: SaveProblemTexts,
): SaveProblem {
  if (failure.code === 'conflict') {
    return { fields: {}, form: texts.conflict };
  }
  if (failure.code === 'validation_failed') {
    const fields: Record<string, string> = {};
    for (const { path } of failure.details ?? []) {
      const name = path.split('.')[0] ?? '';
      // `effects.*.statusId` stands for the field of any row of the list.
      const anyRow = path.replace(/\.\d+(?=\.|$)/g, '.*');
      fields[path] =
        texts.fields[path] ??
        texts.fields[anyRow] ??
        (path === name ? undefined : texts.fields[`${name}.*`]) ??
        texts.fields[name] ??
        UNKNOWN_FIELD;
    }
    return {
      fields,
      form:
        Object.keys(fields).length === 0
          ? 'Dane są nieprawidłowe. Sprawdź formularz.'
          : null,
    };
  }
  return { fields: {}, form: describeFailure(failure) };
}
