import type { Problems } from './situationDraft';

/** What is wrong with the effect in row `index` of the list at `at`, by its own path or a field's. */
export function rowProblem(
  problems: Problems,
  at: string,
  index: number,
): string | null {
  const prefix = `${at}.effects.${index}`;
  const key = Object.keys(problems).find(
    (path) => path === prefix || path.startsWith(`${prefix}.`),
  );
  return key === undefined ? null : (problems[key] ?? null);
}

/** The problems with `path` and everything under it removed; the same object when none. */
export function without(problems: Problems, ...paths: string[]): Problems {
  const hit = (key: string) =>
    paths.some((path) => key === path || key.startsWith(`${path}.`));
  if (!Object.keys(problems).some(hit)) return problems;
  return Object.fromEntries(
    Object.entries(problems).filter(([key]) => !hit(key)),
  );
}
