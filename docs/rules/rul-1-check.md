# RUL-1 — The check

Part of [13-rules.md](../13-rules.md). This is task RUL-1 of `11-backlog.md`:
- the check: natural 1 and 20, roll + modifier against the threshold, four result
  tiers;
- the success chance as a percentage, which the game and the situation editor show.

Sources:
- `03-stats-and-dice.md`: Stats, Dice, Check procedure, Transparency, the
  difficulty table;
- `10-admin-panel.md`: the rules that are not settings; the roll modifier of each
  level is a setting;
- the mockups (`mockups/index.html`): the duel with threshold 16;
- `@pss/shared`: `rules.ts`, `career.ts`, `settings.ts`, `content.ts`.

## Rules (decided)

1. Each rolled choice has a situation type. The type selects the equipment item
   whose level modifies the roll (`EQUIPMENT_FOR_SITUATION_TYPE`):

   | Situation type | Equipment item |
   |----------------|----------------|
   | Talking | Microphone |
   | Appearance | Camera |
   | Gaming | Computer |
   | Chat handling | Monitor |
2. The modifier is the roll modifier of the item's level in the career's settings:
   `equipment.rollModifiers[level - 1]`. By default it is the level − 1: +0 at
   level 1, up to +4 at level 5.
3. Check procedure:
   1. Roll one d20.
   2. A natural 1 is a critical failure and a natural 20 is a critical success,
      whatever the modifier.
   3. Otherwise, roll + modifier ≥ threshold is a success; anything lower is a
      failure.
4. The success chance is the share of the 20 faces that give a success or a critical
   success, in whole percent. It moves in steps of 5. It is never below 5%, because
   a natural 20 always succeeds, and never above 95%, because a natural 1 always
   fails.
5. Odklejka never modifies a roll. Only equipment does.

## Functions

```ts
import type {
  CheckFacts,
  CheckResult,
  EquipmentLevels,
  EquipmentSettings,
  ResultTier,
  RolledChoice,
} from '@pss/shared';
import type { Random } from './random.js';

/** The roll modifier of an item at `level` (rule 2). */
export function rollModifier(level: number, equipment: EquipmentSettings): number;

/** The tier of a natural roll (rule 3). */
export function resultTier(roll: number, modifier: number, threshold: number): ResultTier;

/** The success chance in whole percent (rule 4). */
export function successChancePercent(threshold: number, modifier: number): number;

/** What the player sees about a rolled choice before taking it. */
export function checkFacts(
  choice: Pick<RolledChoice, 'situationType' | 'threshold'>,
  levels: EquipmentLevels,
  equipment: EquipmentSettings,
): CheckFacts;

/** Rolls the check of a choice, with the facts the player saw. */
export function rollCheck(facts: CheckFacts, random: Random): CheckResult;
```

- **`rollModifier`** returns `equipment.rollModifiers[level - 1]`. It throws a
  `RangeError` when:
  - `level` is not a whole number from 1 to `equipment.maxLevel`;
  - the list has no entry for that level.
- **`resultTier`** applies rule 3 in its order: it checks the natural 1 and 20
  before the sum. It throws a `RangeError` when `roll` is not a whole number from 1
  to `DIE_SIDES`.
- **`successChancePercent`** counts the faces 1–20 for which `resultTier` gives
  `success` or `criticalSuccess`, and multiplies the count by 100 / 20.
  - Counting through `resultTier` keeps the chance and the roll from disagreeing.
  - It makes no draw.
- **`checkFacts`** builds the facts step by step:
  - the item comes from `EQUIPMENT_FOR_SITUATION_TYPE`;
  - its level comes from `levels`;
  - the modifier comes from `rollModifier`;
  - the chance comes from `successChancePercent`.
- **`rollCheck`** makes one draw, `random.int(1, DIE_SIDES)`.
  - It returns the facts without `chancePercent`, plus three new fields:
    - `roll`;
    - `total`, which is roll + modifier;
    - `tier`, which comes from `resultTier`.
  - It takes the modifier from `facts` as given. The facts come from the same
    career state the player saw: equipment changes only between streams, never
    between seeing a choice and taking it.

Callers:
- CAR-2 builds the choice views with `checkFacts`, which gives the chance shown
  next to the threshold.
- CAR-3 rolls with `rollCheck` and a secure `Random`, and keeps the `CheckResult`
  in the career log.
- SIT-2 shows the chance at each equipment level. For each level it calls
  `successChancePercent(threshold, rollModifier(level, equipment))`.

## Edge cases

| Case | Result |
|------|--------|
| Natural 1, and roll + modifier would reach the threshold | Critical failure |
| Natural 20, and roll + modifier stays below the threshold | Critical success |
| Roll + modifier equals the threshold | Success |
| Threshold at most 2 + modifier, e.g. 2 at +0, or any threshold of 1 or less | Every face but the 1 succeeds: 95% |
| Threshold above 19 + modifier, e.g. 20 at +0 or 25 at +4 | Only the natural 20 succeeds: 5% |
| A negative roll modifier in the settings | Allowed; the same rules apply |
| Level 0, a level above `maxLevel`, or `rollModifiers` shorter than `maxLevel` | `RangeError` |
| `Random` returns 0 or 21 | `RangeError`, from `resultTier` |

## Test cases

### `successChancePercent`

The first eight rows are the difficulty table of `03-stats-and-dice.md`: Easy 8,
Medium 12, Hard 16 and Very hard 19, each at +0 and +4.

| Threshold | Modifier | Chance | Source |
|-----------|----------|--------|--------|
| 8 | 0 | 65 | `03`, difficulty table |
| 8 | 4 | 85 | `03` |
| 12 | 0 | 45 | `03` |
| 12 | 4 | 65 | `03` |
| 16 | 0 | 25 | `03` |
| 16 | 4 | 45 | `03` |
| 19 | 0 | 10 | `03` |
| 19 | 4 | 30 | `03` |
| 16 | 3 | 40 | Mockup, situation screen: "Próg 16, Szansa 40%" |
| 2 | 0 | 95 | Upper limit |
| 1 | 0 | 95 | Upper limit |
| 20 | 0 | 5 | Lower limit |
| 25 | 4 | 5 | Lower limit |
| 10 | −1 | 50 | Negative modifier |

### `resultTier`

| Roll | Modifier | Threshold | Tier |
|------|----------|-----------|------|
| 1 | 4 | 5 | `criticalFailure` |
| 1 | 0 | 1 | `criticalFailure` |
| 20 | 0 | 25 | `criticalSuccess` |
| 20 | 4 | 8 | `criticalSuccess` |
| 12 | 0 | 12 | `success` |
| 11 | 0 | 12 | `failure` |
| 2 | 0 | 2 | `success` |
| 19 | 0 | 20 | `failure` |
| 15 | 3 | 16 | `success` |
| 12 | 3 | 16 | `failure` |
| 0 or 21 | 0 | 10 | `RangeError` |

### `checkFacts` and `rollCheck`: the duel from the mockups

The duel is a gaming choice with threshold 16. The computer is at level 4 and the
dice show 15. The levels below are those of the mockup's shop screen.

- `checkFacts({ situationType: 'gaming', threshold: 16 }, { microphone: 2, camera: 1, computer: 4, monitor: 1 }, DEFAULT_SETTINGS.equipment)`
  returns
  `{ situationType: 'gaming', item: 'computer', threshold: 16, modifier: 3, chancePercent: 40 }`.
- `rollCheck(facts, scripted [15])` returns
  `{ situationType: 'gaming', item: 'computer', threshold: 16, modifier: 3, roll: 15, total: 18, tier: 'success' }`.
  This matches the result screen: "15 na kości + 3 za komputer = 18, próg 16".
- The same facts with other scripted rolls:

  | Script | Roll | Total | Tier |
  |--------|------|-------|------|
  | [1] | 1 | 4 | `criticalFailure` |
  | [12] | 12 | 15 | `failure` |
  | [13] | 13 | 16 | `success` |
  | [20] | 20 | 23 | `criticalSuccess` |
- `rollCheck` draws exactly once, with min 1 and max 20.

### `rollModifier` with `DEFAULT_SETTINGS.equipment`

- Levels 1 to 5 give 0, 1, 2, 3 and 4 (`03`, equipment table).
- Levels 0 and 6 throw a `RangeError`.

### The editor's use (SIT-2)

Threshold 12 at levels 1 to 5, with the defaults, gives 45, 50, 55, 60 and 65.

## Not in RUL-1

- Whether a choice can be taken, and the lock reason shown: CAR-2 and CAR-3. The
  checks are the odklejka range, the required status and whether the player can
  afford the cost.
- Paying the cost of a choice and applying the outcome of the tier: RUL-2 and
  CAR-3.
- The secure random source: CAR-3.
