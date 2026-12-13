# RUL-6 — The score

Part of [13-rules.md](../13-rules.md). This is task RUL-6 of `11-backlog.md`:
- the four weighted components;
- the starting point's multiplier;
- rounding down;
- the weeks survived.

The example of `05-career.md` (24 080) is a test.

Sources:
- `05-career.md`: the endings and the score;
- `03-stats-and-dice.md`: the starting points and their multipliers;
- `@pss/shared`: `ScoreBreakdown`, `ScoreLine`, `ScoreWeights`,
  `StartingPoint.scoreMultiplierPercent`, `SummaryStep`.

## Rules (decided)

1. A career ends in one of three ways: `completed`, `bankruptcy` or
   `endedByOutcome`. Every ending leads to the summary, and its score counts for
   the ranking (`05`).
2. The score has four components (`05`). Their weights are settings:

   | Component | Value | Default weight |
   |-----------|-------|----------------|
   | Subscriptions | The final subscriptions | 10 |
   | Money | The final money. It earns points only when it is positive | 1 |
   | Equipment | The levels above level 1, all four items together | 500 |
   | Weeks | The weeks survived (rule 4) | 100 |

3. The sum of the four is multiplied by the starting point's multiplier and rounded
   down (`05`). The multipliers are settings, kept in percent:
   - hard: ×2, which is 200;
   - normal: ×1.4, which is 140;
   - easy: ×1, which is 100.
4. The weeks survived are the weeks whose settlement ran. The owner decided this on
   2026-12-12, and `05` says so:

   | How the career ended | Weeks survived |
   |----------------------|----------------|
   | Completed | `careerLengthWeeks`, 52 by default |
   | At an outcome in week 12: an `endCareer` effect, or bankruptcy after the outcome | 11 |
   | Bankruptcy in the settlement of week 12 | 12 |

   A career that goes bankrupt right after accepting a sponsor, at the start of week
   12, also counts 11.
5. The summary lists each component on its own line, so the player sees where the
   score came from (`05`). That is `ScoreBreakdown`.

## Functions

```ts
import type { CareerStats, ScoreBreakdown, ScoreWeights } from '@pss/shared';

/** The weeks whose settlement ran (rule 4). */
export function weeksSurvived(week: number, endedInSettlement: boolean): number;

/** The score of an ended career (rules 2 and 3). */
export function calculateScore(
  stats: Pick<CareerStats, 'subscriptions' | 'money' | 'equipment'>,
  weeksSurvived: number,
  weights: ScoreWeights,
  multiplierPercent: number,
): ScoreBreakdown;
```

Neither function makes a draw.

### `weeksSurvived`

- It returns `week` when `endedInSettlement` is true, otherwise `week − 1`.
- `endedInSettlement` is true when the weekly settlement ended the career (RUL-3).
  It is false when the career ended before it:
  - an outcome ended it (RUL-2);
  - a sponsor's terms ended it (RUL-2).

  It is the same fact as `SummaryStep.lastSettlement` not being null.
- It throws a `RangeError` when `week` is below 1.

### `calculateScore`

| Line | `value` | `weight` | `points` |
|------|---------|----------|----------|
| `subscriptions` | `stats.subscriptions` | `weights.subscription` | value × weight |
| `money` | `stats.money`, which can be negative | `weights.money` | max(value, 0) × weight |
| `equipment` | The sum of (level − 1) over `EQUIPMENT_ITEMS` | `weights.equipmentLevel` | value × weight |
| `weeks` | `weeksSurvived` | `weights.week` | value × weight |

- `sum` is the four `points` added together.
- `multiplierPercent` is the one given.
- `total` is `percentOfRoundedDown(sum, multiplierPercent)` (RUL-2).
- It throws a `RangeError` when:
  - the subscriptions are below 0;
  - an equipment level is below 1;
  - `weeksSurvived` is below 0;
  - the multiplier is not a whole number. `percentOfRoundedDown` throws this one.

The caller takes both of these from the career's settings version:
- `weights` is its `scoreWeights`;
- `multiplierPercent` is the `scoreMultiplierPercent` of the career's starting
  point.

### The highest possible score (ADM-4)

`ranking_entries` stores the score, its four points and the final stats as `int4`,
at most 2 147 483 647. With the limits of RUL-2 rule 3, these are the largest
points a career can reach:

| Line | Largest points |
|------|----------------|
| `subscriptions` | `SUBSCRIPTIONS_MAX` × `weights.subscription` |
| `money` | `MONEY_MAX` × `weights.money` |
| `equipment` | `EQUIPMENT_ITEMS.length` (4) × (`equipment.maxLevel` − 1) × `weights.equipmentLevel` |
| `weeks` | `careerLengthWeeks` × `weights.week` |

The largest `sum` is the four added together. The largest `total` is
`percentOfRoundedDown` of that sum by the largest `scoreMultiplierPercent` of the
starting points. ADM-4 refuses a gameplay settings version when the largest `sum`
or the largest `total` is above 2 147 483 647; then no line is above it either.
With the defaults: 100 000 000 + 100 000 000 + 8 000 + 5 200 = 200 013 200 points,
and 400 026 400 at 200%.

## Edge cases

| Case | Result |
|------|--------|
| Money below 0 | The money line has 0 points, and its value stays negative |
| Every item at level 1 | The equipment value is 0 |
| An outcome ends the career in week 1 | 0 weeks survived |
| A total with a fraction | Rounded down: 17 201 at 140% is 24 081 |
| Subscriptions below 0, a level below 1, or weeks below 0 | `RangeError` |
| A multiplier that is not a whole number, such as 1.4 instead of 140 | `RangeError` |

## Test cases

All cases use the weights of `DEFAULT_SETTINGS` (10, 1, 500, 100) unless they say
otherwise.

### The example of `05`

The career has 600 subscriptions and 3000 zł. Its equipment is microphone 3,
camera 3, computer 2 and monitor 2. It is completed (52 weeks) on the normal
starting point (140).

| Line | `value` | `weight` | `points` |
|------|---------|----------|----------|
| `subscriptions` | 600 | 10 | 6000 |
| `money` | 3000 | 1 | 3000 |
| `equipment` | 6 | 500 | 3000 |
| `weeks` | 52 | 100 | 5200 |

`sum` 17 200, `multiplierPercent` 140, `total` 24 080.

With the same stats:

| Change | Result |
|--------|--------|
| Multiplier 200 | `total` 34 400 |
| Multiplier 100 | `total` 17 200 |
| 3001 zł | `sum` 17 201, `total` 24 081: 24 081.4, rounded down |

### Careers of the other specifications

| Career | Weeks survived | Points of the four lines | `sum` | Multiplier | `total` |
|--------|----------------|--------------------------|-------|------------|---------|
| The hard start, bankrupt in the settlement of week 7 (RUL-3): 24 subscriptions, −1148 zł, every item at level 1 | 7, from `weeksSurvived(7, true)` | 240; 0 (value −1148); 0; 700 | 940 | 200 | 1880 |
| The critical failure at the gala in week 14 (RUL-2): 320 subscriptions, 1850 zł, equipment 2/1/4/1 | 13, from `weeksSurvived(14, false)` | 3200; 1850; 2000 (value 4); 1300 | 8350 | 140 | 11 690 |

### Weights from the settings

The stats of the `05` example, with the weights `{ subscription: 5, money: 2,
equipmentLevel: 250, week: 50 }` and the multiplier 100, give:
- the sum 3000 + 6000 + 1500 + 2600 = 13 100;
- the total 13 100.

### Small numbers

| Stats | Weeks | Multiplier | `sum` | `total` |
|-------|-------|------------|-------|---------|
| 0 subscriptions, 1 zł, every item at level 1 | 0 | 140 | 1 | 1: 1.4, rounded down |
| 0 subscriptions, 0 zł, every item at level 1 | 0 | 140 | 0 | 0 |

### `weeksSurvived`

| `week` | `endedInSettlement` | Result | Ending |
|--------|---------------------|--------|--------|
| 52 | true | 52 | Completed |
| 12 | false | 11 | At an outcome in week 12 |
| 12 | true | 12 | Bankruptcy in the settlement of week 12 |
| 1 | false | 0 | At the first outcome |
| 0 | true | `RangeError` | — |

### Errors

`calculateScore` throws a `RangeError` on the stats of the `05` example with any
one of these changes:
- −1 subscriptions;
- the camera at level 0;
- −1 weeks survived;
- the multiplier 1.4.

## Not in RUL-6

- The summary step and the ranking entry: CAR-4 and CAR-5.
- The order of the ranking and equal scores: CAR-5.
