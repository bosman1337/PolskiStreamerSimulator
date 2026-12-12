# 13 — Rules module

Status: **specification** of tasks RUL-1 to RUL-7 (`11-backlog.md`, Sprint 3). The
Architect wrote it on 2026-12-12.

Every rule in these documents restates a decided rule from documents 02–10 and names
its source. The Architect also made some builder's calls for the whole module: the
function signatures, the file names and the random source. They are fixed here so
that the tasks that call the module (CAR-*, SIT-2, RUL-8) can rely on them.

## What the module is

- Game rules are a pure module inside the API (`08-tech.md`), in
  `source/apps/api/src/rules/`.
- It imports only `@pss/shared` and its own files. No NestJS, no Prisma, no Node.js
  modules (`node:crypto` included), no clock and no environment variables.
- Every function returns the same result for the same arguments. Chance comes only
  through a `Random` argument (below).
- Functions never change their arguments; they return new values.
- Shapes that the API sends or stores (a check, a settlement, a score) are the
  types of `@pss/shared`. Shapes that only the rules use are declared in the module.
- The module does not validate content or settings: the API validates them when
  they are saved. An argument that breaks a stated precondition, such as a roll of
  21 or an equipment level of 0, is a bug, and the function throws a `RangeError`.
- Content that cannot give what a function needs is a fault of the content, not a
  bug. Examples are a text with an unknown placeholder and a phrase list too small
  for a nickname. The function then throws a `ContentError` (RUL-7, call 9), and the
  API answers it with 503 and a log entry that names the content.

Proposed layout (the builder may refine it):

| File | Holds | Task |
|------|-------|------|
| `random.ts` | The `Random` interface | RUL-1 |
| `check.ts` | The check and the success chance | RUL-1 |
| `percent.ts` | The one formula for a percentage of a whole number | RUL-2 |
| `effects.ts` | Applying effects | RUL-2 |
| `settlement.ts` | The weekly settlement | RUL-3 |
| `situation-draw.ts` | Drawing a situation | RUL-4 |
| `sponsor-offer.ts` | The sponsor check | RUL-5 |
| `score.ts` | The score | RUL-6 |
| `texts/` | Placeholders, nicknames, masking | RUL-7 |
| `index.ts` | The public functions of the module | — |

Tests sit next to the code (`check.test.ts`), as everywhere else in the repository.

## Randomness

Randomness is always passed into the module (`11-backlog.md`), so every test fixes
its rolls.

```ts
/** The only source of chance in the rules. */
export interface Random {
  /** A whole number from `min` to `max`, both included, each equally likely. */
  int(min: number, max: number): number;
}
```

| Need | Draw |
|------|------|
| A d20 roll | `random.int(1, DIE_SIDES)` |
| A chance of P percent (an extra situation, a sponsor offer) | It happens when `random.int(1, 100) <= P`. One draw is made even when P is 0 or 100 |
| One item of a list of n items | The item at `random.int(0, n - 1)`. No draw when the list is empty |

- Each specification lists the draws a function makes and their order. Tests
  depend on that order, so it is part of the contract.
- In production the API passes a `Random` backed by `crypto.randomInt(min, max + 1)`,
  because dice come from a cryptographically secure source (`08-tech.md`). That
  adapter lives outside the module.
- Tests pass a scripted `Random`. It returns the given numbers in order and fails
  the test when a number is outside `min`–`max`, when the script runs out, or when
  numbers are left over at the end of the test.

## Numbers

- Stats, money, prices, thresholds and percentages are whole numbers. Percentages
  are percent numbers: 14 means 14%.
- Compute with whole numbers, divide once at the end, then round as the rule says.
  Never multiply by a fraction such as 1.15 or 1.4. In JavaScript
  `Math.floor(100 * 1.15)` is 114, and `2.5 * 1.4` is 3.4999999999999996.
- Each rule states its own rounding. For example, one-off changes of subscriptions
  and the score round down (`03-stats-and-dice.md`, `05-career.md`).

## Test fixtures

- `DEFAULT_SETTINGS` holds the gameplay settings of version 1, the same values as
  the API-1 seed. Version 2 has since lowered the living costs to 130 zł
  (`15-balance-simulation.md`). The fixtures stay on version 1, so the examples
  in the specifications keep their numbers.
- Test cases take their numbers from the documents wherever a document has an
  example, and each case names its source.

## Specifications

| Task | Specification | Covers |
|------|---------------|--------|
| RUL-1 | [rules/rul-1-check.md](rules/rul-1-check.md) | The check and the success chance |
| RUL-2 | [rules/rul-2-effects.md](rules/rul-2-effects.md) | Effects of outcomes, sponsors and statuses |
| RUL-3 | [rules/rul-3-settlement.md](rules/rul-3-settlement.md) | The weekly settlement |
| RUL-4 | [rules/rul-4-situation-draw.md](rules/rul-4-situation-draw.md) | Drawing a situation |
| RUL-5 | [rules/rul-5-sponsor-offer.md](rules/rul-5-sponsor-offer.md) | The sponsor check |
| RUL-6 | [rules/rul-6-score.md](rules/rul-6-score.md) | The score |
| RUL-7 | [rules/rul-7-texts.md](rules/rul-7-texts.md) | Placeholders, nicknames, masking |
