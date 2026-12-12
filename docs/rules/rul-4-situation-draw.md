# RUL-4 — Drawing a situation

Part of [13-rules.md](../13-rules.md). This is task RUL-4 of `11-backlog.md`. It
covers:
- which situations are eligible;
- priority situations first, unused situations first;
- falling back to the situation used longest ago;
- status offers that return after 8 weeks;
- the case where nothing is eligible;
- the chance of the week's extra situation.

Sources:
- `04-events.md`: the situation fields and the drawing rules;
- `02-core-loop.md`: the week sequence, steps 2 and 5, and the case where the pool
  runs out;
- `03-stats-and-dice.md`: the defaults (an extra situation 25%, a status offer
  returning after 8 weeks);
- `@pss/shared`: `Situation`, `Choice`, `CareerLogEntry`, `GameplaySettings`.

## Rules (decided)

1. A situation is eligible only when all of these hold (`04`):
   - it is enabled;
   - the player's odklejka is inside its odklejka range, both ends included;
   - its week range is null, or the current week is inside it, both ends included;
   - its required status is null, or the player holds it.
2. A situation is used once it has been drawn in this career. Unused situations
   come first (`04`).
3. Among the eligible unused situations, the priority ones come first (`04`):
   - if any of them is a priority situation, one of the priority ones is drawn;
   - otherwise one of all of them is drawn;
   - every candidate has the same chance.
4. A situation that offers a status may have been refused or failed. It becomes
   eligible again after `statusOfferRetryWeeks` weeks (8 by default), as long as
   the player still does not hold the status (`04`, `03`). It then counts as
   unused.
5. When no unused situation is eligible, the game takes the eligible situation used
   longest ago (`04`, `02`). This takes no draw.
6. When nothing at all is eligible, the week has no situation and passes with the
   settlement alone (`02`).
7. After the outcome of the week's situation, if the career goes on, the chance
   `extraSituationChancePercent` (25% by default) gives one more situation. It is
   drawn by the same rules (`02`, step 5).

## Open: waiting for the owner (asked 2026-12-12)

Rule 5 leaves two gaps.

| Gap | Recommendation |
|-----|----------------|
| (a) Does priority count among the used situations? | Yes. Among the used situations the priority ones come first, then the one used longest ago |
| (b) May a situation that offers a status come back through rule 5? | No. It comes back only by rule 4: never before the 8 weeks, never while the status is held |

The lines below that depend on the answers are marked **(open)**.

## Architect's calls

These fill gaps in the documents. They were reported to the owner through
chief-of-staff on 2026-12-12.

1. A situation drawn in the current week is not eligible again in that week. So the
   extra situation never repeats the week's first one. If nothing else is eligible,
   the week has no extra situation.
2. A situation offers the statuses granted by the `grantStatus` effects in the
   outcomes of its choices. Such a situation is eligible only while the player
   lacks at least one of those statuses, even when it is unused. Otherwise a
   priority situation offering a held status would push ordinary situations aside
   for nothing.
3. "Refused or failed" means that the player does not hold the status: a status is
   kept until the career ends, so a player who got it still holds it. The 8 weeks
   count from the week the situation was last drawn. Drawn in week 2, it is
   eligible again from week 10.
4. The history of draws is the career log (`CareerLogEntry`), oldest first.
   - Each drawn situation ends with a choice, and CAR-3 logs it before the next
     draw, so every drawn situation is in the log.
   - "Used longest ago" compares the position of each situation's last entry in
     the log, so two situations of the same week are still in order.
5. The candidates keep the order in which the caller passes the situations, sorted
   by id. A drawn number then always means the same situation, and the tests rely
   on that.

## Functions

```ts
import type {
  CareerLogEntry,
  CareerState,
  GameplaySettings,
  Situation,
  StatusId,
} from '@pss/shared';
import type { Random } from './random.js';

/** The statuses a situation offers (call 2), each once. */
export function offeredStatusIds(situation: Situation): StatusId[];

/** Draws the week's next situation; null when nothing is eligible. */
export function drawSituation(
  situations: readonly Situation[],
  state: CareerState,
  history: readonly Pick<CareerLogEntry, 'situationId' | 'week'>[],
  settings: GameplaySettings,
  random: Random,
): Situation | null;

/** Whether the week gets an extra situation (rule 7). */
export function rollExtraSituation(
  settings: GameplaySettings,
  random: Random,
): boolean;
```

### `offeredStatusIds`

- It lists the `statusId` of every `grantStatus` effect in the situation's outcomes.
- It reads the choices in their order. For a rolled choice it reads the outcomes in
  the order of `RESULT_TIERS`.
- Each status appears once, where it first appears.
- It returns an empty list when the situation offers no status.

### `drawSituation`

1. It throws a `RangeError` when:
   - the career has ended;
   - `week` is outside 1–`careerLengthWeeks`.
2. For each situation, in the order given, it works out three things:
   - **eligible**: rule 1, and calls 1 and 2;
   - **last draw**: the situation's last entry in `history`, with its week and its
     position; with no entry, the situation is unused;
   - **fresh**: the situation is unused, or it offers a status and
     `week − week of the last draw >= statusOfferRetryWeeks` (rule 4, call 3).
3. The candidates are the situations that are both eligible and fresh. If there are
   any:
   - take the priority ones if there are any, otherwise all of them;
   - return the item at `random.int(0, n − 1)`.
4. Otherwise the fallback is every situation that is eligible, used, and offers no
   status **(open b)**. If there is any:
   - take the priority ones if there are any, otherwise all of them **(open a)**;
   - return the one whose last entry comes first in `history`. This takes no draw.
5. Otherwise it returns null, with no draw.

The caller leaves out removed situations:
- a removed situation is hidden, with `deletedAt` set, so that the career log keeps
  its reference (ADM-3);
- a disabled situation can be passed, because rule 1 leaves it out.

Entries of `history` for a situation that is not in `situations`, such as a removed
one, are ignored.

**Draws:** exactly one when step 3 has candidates, even a single candidate
(`random.int(0, 0)`). None otherwise.

### `rollExtraSituation`

It makes one draw and returns `random.int(1, 100) <= extraSituationChancePercent`.

### The draws of a week, for orientation (CAR-2, CAR-3)

1. In weeks 4, 8, …: the sponsor check (RUL-5) and the player's answer.
2. `drawSituation` for the week's situation, then its texts (RUL-7).
3. The player's choice, and the check of a rolled choice (RUL-1).
4. If the career goes on: `rollExtraSituation`. If it returns true, steps 2 and 3
   run once more.

## Edge cases

| Case | Result |
|------|--------|
| A disabled situation | Never drawn, also not as the fallback |
| Odklejka or week at an end of the range | Eligible: both ends are included |
| A required status the player does not hold | Not drawn |
| A situation that offers only statuses the player holds | Never drawn (call 2) |
| A situation that offers two statuses, one of them held | Still eligible (call 2) |
| A situation drawn in the current week | Not drawn again this week (call 1) |
| A status offer drawn 7 weeks ago, status not held | Not drawn, and not the fallback either **(open b)** |
| A single candidate | Still one draw: `random.int(0, 0)` |
| No candidates and no fallback | null, with no draw |
| A `history` entry for a situation that is not in the list, such as a removed one | Ignored |
| An ended career, or a week outside 1–`careerLengthWeeks` | `RangeError` |

## Test cases

All cases use `DEFAULT_SETTINGS`.

### The content

Six situations, passed sorted by id. Each has two choices: a rolled choice `go`
(success +10 subscriptions) and a choice without a roll `skip` (−2%).

The exception is `partner-invite`:
- its rolled choice `join` grants the status `partner-network` on a success and on
  a critical success;
- its choice without a roll is `decline`.

Only the fields that matter are shown:

| Id | Enabled | Odklejka | Weeks | Required status | Priority |
|----|---------|----------|-------|-----------------|----------|
| `duel` | Yes | 0–100 | Any | — | No |
| `first-stream` | Yes | 0–100 | 1–4 | — | No |
| `gala` | Yes | 60–100 | Any | — | No |
| `old-drama` | No | 0–100 | Any | — | No |
| `partner-invite` | Yes | 0–100 | Any | — | Yes |
| `partner-meetup` | Yes | 0–100 | Any | `partner-network` | No |

The career has odklejka 50 and no statuses unless a case says otherwise. A history
is written as (situation, week), oldest first.

`H` is this history: (`partner-invite`, 2), (`first-stream`, 2), (`duel`, 3),
(`gala`, 6). The player refused `partner-invite` in week 2.

### `drawSituation`

| # | Week | Odklejka | Statuses | History | Script | Result | What it shows |
|---|------|----------|----------|---------|--------|--------|---------------|
| 1 | 2 | 50 | — | — | [0] | `partner-invite` | Priority first. The candidates are `duel`, `first-stream` and `partner-invite`, and only `partner-invite` is a priority one |
| 2 | 2 | 50 | — | (`partner-invite`, 2) | [1] | `first-stream` | The extra situation: the candidates are `duel` and `first-stream` (call 1). [0] gives `duel` |
| 3 | 6 | 65 | — | (`partner-invite`, 2), (`first-stream`, 2), (`duel`, 3) | [0] | `gala` | The odklejka range. `first-stream` is outside its weeks |
| 4 | 10 | 50 | — | `H` | [0] | `partner-invite` | The status offer is back after 8 weeks (call 3) |
| 5 | 9 | 65 | — | `H` | none | `duel` | After 7 weeks `partner-invite` is not back yet, and nothing unused is eligible. The fallback takes `duel` (week 3) before `gala` (week 6) **(open b)** |
| 6 | 12 | 50 | `partner-network` | `H`, (`partner-invite`, 10) | [0] | `partner-meetup` | The required status |
| 7 | 13 | 50 | `partner-network` | `H`, (`partner-invite`, 10), (`partner-meetup`, 12) | none | `duel` | The fallback. `partner-invite` is never drawn again because its status is held (call 2) |

### The open questions

| # | Content | Week | History | Result |
|---|---------|------|---------|--------|
| 8 | `breaking-news` (priority, offers no status), `duel` | 5 | (`duel`, 1), (`breaking-news`, 2) | `breaking-news`, although `duel` was drawn longer ago **(open a)** |
| 9 | `duel`, `partner-invite` | 5 | (`partner-invite`, 1), (`duel`, 2) | `duel`, although `partner-invite` was drawn longer ago **(open b)** |

### More edges

| # | Content | Week | Odklejka | Statuses | History | Script | Result |
|---|---------|------|----------|----------|---------|--------|--------|
| 10 | `gala` | 5 | 50 | — | — | none | null |
| 11 | None | 5 | 50 | — | — | none | null |
| 12 | `duel` | 3 | 50 | — | (`duel`, 3) | none | null (call 1) |
| 13 | `duel`, `first-stream` | 2 | 50 | — | — | [0] / [1] | `duel` / `first-stream`: the order of the list |
| 14 | `edge`: odklejka 50–50, weeks 7–7 | 7 | 50 | — | — | [0] | `edge`: both ends included |
| 15 | `edge`: odklejka 51–100 | 7 | 50 | — | — | none | null |
| 16 | `two-statuses` (see below), `duel` | 5 | 50 | `partner-network` | — | [0] | `two-statuses`: it still offers `fan-club` |
| 17 | The same | 5 | 50 | `partner-network`, `fan-club` | — | [0] | `duel` |
| 18 | `duel` | 5 | 50 | — | (`removed-one`, 1) | [0] | `duel`: the entry of a removed situation is ignored |

`two-statuses` is a priority situation:
- its choice `a` grants `partner-network`;
- its choice `b` grants `fan-club`;
- its choice `skip` has no roll.

`drawSituation` throws a `RangeError`:
- on a career whose `endReason` is `bankruptcy`;
- in week 53.

### `offeredStatusIds`

| Situation | Result |
|-----------|--------|
| `partner-invite` | `['partner-network']` |
| `duel` | `[]` |
| `two-statuses` | `['partner-network', 'fan-club']` |

### `rollExtraSituation`

| `extraSituationChancePercent` | Script | Result |
|-------------------------------|--------|--------|
| 25 | [25] | true |
| 25 | [26] | false |
| 25 | [1] | true |
| 25 | [100] | false |
| 0 | [1] | false: one draw even at 0 |
| 100 | [100] | true |

## Not in RUL-4

- Showing the situation:
  - its placeholders and nicknames (RUL-7);
  - the locks of its choices (CAR-2).
- Keeping the drawn situation with the pending step, and the career log (CAR-2,
  CAR-3).
- The coverage view, which shows the author where the content leaves gaps
  (`10-admin-panel.md`).
