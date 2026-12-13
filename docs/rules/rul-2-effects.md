# RUL-2 — Effects

Part of [13-rules.md](../13-rules.md). This is task RUL-2 of `11-backlog.md`. It
covers:
- every entry of the effects catalog, instant and weekly;
- the limits: equipment 1–5, odklejka 0–100, subscriptions 0–10 000 000, money
  −100 000 000 to 100 000 000;
- percentage changes with a minimum;
- granting a status;
- ending the career.

Sources:
- `04-events.md`: the effects catalog and its rules;
- `03-stats-and-dice.md`: the one-off change of subscriptions by a percentage;
- `05-career.md`: statuses, sponsors, the three endings;
- `02-core-loop.md`: the week sequence and the money rules;
- the mockups (`mockups/index.html`): the duel in week 14 and the sponsor offer;
- `@pss/shared`: `effects.ts`, `career.ts`, `content.ts`, `settings.ts`.

## Rules (decided)

1. The outcomes of choices, sponsors and statuses all use the same catalog of
   effects (`04`).
2. An instant effect applies once: when the outcome happens, or when the sponsor is
   accepted. A weekly effect works in every weekly settlement while it lasts (RUL-3).
3. Limits (`04`):

   | Stat | Limit |
   |------|-------|
   | Equipment | From level 1 to the maximum level (5 by default) |
   | Odklejka | 0–100 (`ODKLEJKA_MIN`, `ODKLEJKA_MAX`) |
   | Subscriptions | 0 to 10 000 000 (`SUBSCRIPTIONS_MAX`) |
   | Money | −100 000 000 to 100 000 000 (`MONEY_MIN`, `MONEY_MAX`) |

   A change that would cross a limit stops at the limit.

   The limits of subscriptions and money lie far beyond what play reaches: in
   the balance simulation (`15-balance-simulation.md`) a career ends with about
   23 000 points. They exist to keep every stored number within the database's
   `int4`, whatever the content:
   - growth effects add up, and a status lasts the whole career;
   - without the limits, a career could grow past what can be stored and fail on
     every later call.

   Below 0, the bankruptcy check (rule 8) ends the career long before the lower
   limit of money is reached.

   The owner decided the upper limits of subscriptions and money on 2026-12-13
   (#23). The lower limit of money is the Architect's call, for the same reason.
   The constants `SUBSCRIPTIONS_MAX`, `MONEY_MIN` and `MONEY_MAX` are in
   `@pss/shared`, next to `ODKLEJKA_MIN` and `ODKLEJKA_MAX`.

   The settings stay within these limits too. ADM-4 refuses a gameplay settings
   version in four cases:
   - a starting point whose subscriptions lie outside the limits, or whose money
     is above `MONEY_MAX` or at or below `MONEY_MIN`: no bankruptcy limit could
     be above `MONEY_MIN` and at most that money;
   - a bankruptcy limit at or below `MONEY_MIN`, which money could never cross;
   - a bankruptcy limit above the money of at least one starting point: every
     career from that point would be bankrupt at its first check. This also
     refuses a limit above `MONEY_MAX`;
   - a highest possible score that does not fit the database (RUL-6).

   The examples use the default starting points (`03`): 0 zł, 1 500 zł and
   6 000 zł.

   | Settings (the rest as the defaults) | ADM-4 |
   |--------------------------------------|-------|
   | Bankruptcy limit −1000 (the default) | Accepted |
   | Bankruptcy limit 0 | Accepted: the 0 zł of the hard start equals the limit, so it is not below it |
   | Bankruptcy limit −100 000 000 | Refused: at `MONEY_MIN` |
   | Bankruptcy limit 100 | Refused: above the 0 zł of the hard start, though below the money of the other two |
   | Bankruptcy limit 200 000 000 | Refused: above the money of every starting point, and above `MONEY_MAX` |
   | One starting point with 20 000 000 subscriptions | Refused: above `SUBSCRIPTIONS_MAX` |
   | One starting point with −100 000 000 zł | Refused: at `MONEY_MIN`, so no bankruptcy limit fits |
   | One starting point with −99 999 999 zł, bankruptcy limit −99 999 999 | Accepted |
4. One-off change of subscriptions by a percentage (`03`, decided 2026-12-12):
   1. Change = subscriptions × percentage / 100, rounded down. Down means towards
      minus infinity, so −16.5 becomes −17.
   2. With a minimum, the change is at least that big, in its own direction.
   3. Subscriptions then stop at 0.
5. How long a weekly effect lasts:

   | Source | Duration |
   |--------|----------|
   | Outcome | Its own `weeks` |
   | Sponsor | `sponsorDurationWeeks` of the settings |
   | Status | Until the career ends |

   An effect counts in the settlement of the week it was gained in. Its `weeksLeft`
   therefore starts at the full duration: 4 weeks gained in week 5 count in weeks
   5–8.
6. A status is held from the moment it is granted until the career ends. Its effects
   are copied into the career when it is granted, together with the status name, so
   a later edit of the status changes nothing (`@pss/shared`, `ActiveEffect`).
7. The cost of a choice is paid when the choice is taken, whatever the result. A
   choice with a cost can be taken only with the money for it, so a cost never takes
   money below 0. A free choice can be taken at any money, below 0 too: living costs
   take money below 0, and every situation holds a free choice so the player can
   always act (`02`).
8. Two things end a career here (`02`, `05`):
   - an `endCareer` effect ends it as `endedByOutcome`;
   - money below the bankruptcy limit ends it as `bankruptcy`. This is checked
     after every outcome.
9. Accepting a sponsor takes no roll. Its effects apply, and it becomes the active
   sponsor for `sponsorDurationWeeks` weeks. No new offer comes while it is active
   (`05`).
10. The money effects of a sponsor, instant and weekly, and the weekly costs of a
    status work like the penalties of an outcome:
    - they may take money below 0;
    - bankruptcy is checked right after a sponsor is accepted.

    The player sees the full terms of an offer and may decline it. The owner
    decided this on 2026-12-12, and `02` says so.

## Architect's calls

These fill gaps in the documents. Calls 1–4 were reported to the owner through
chief-of-staff, who raised no objection on 2026-12-12. Calls 5 and 6 only spell
out the documents:
- call 5 follows `03`: the minimum applies "in its own direction";
- call 6 follows `05`: a sponsor may give any effect of the catalog.

1. The effects of one list apply one after another, in the order the editor shows
   them. Each starts from the state the previous one left and stops at its limit.
   At 100 subscriptions, [+50, +10%] gives 165, and [+10%, +50] gives 160.
2. An outcome that ends the career still applies all of its effects. The final
   stats count for the score.
3. An outcome may both end the career and take money below the bankruptcy limit.
   The ending is then `endedByOutcome`: the outcome ends the career at once, and
   the bankruptcy check comes after it.
4. Granting a status that is already held changes nothing. Its effects are not
   copied a second time.
5. The minimum of a percentage effect is a size, a number of 0 or more. Its
   direction is that of the percentage. A percentage of 0 changes nothing.
6. The catalog allows any effect for a sponsor (`05`):
   - an `endCareer` in its terms ends the career as `endedByOutcome`;
   - a `grantStatus` in its terms grants the status, as an outcome does.

## Functions

```ts
import type {
  CareerState,
  GameplaySettings,
  OutcomeEffect,
  Sponsor,
  Status,
  StatusId,
} from '@pss/shared';

/** amount × percent / 100, rounded down to a whole number (percent.ts). */
export function percentOfRoundedDown(amount: number, percent: number): number;

/** The one-off change of subscriptions by a percentage, before the limit (rule 4). */
export function subscriptionsPercentChange(
  subscriptions: number,
  percent: number,
  minimum: number | null,
): number;

/** Pays the cost of a choice (rule 7). */
export function payChoiceCost(state: CareerState, cost: number): CareerState;

/** Applies the effects of the outcome of a choice. */
export function applyOutcome(
  state: CareerState,
  effects: readonly OutcomeEffect[],
  statuses: ReadonlyMap<StatusId, Status>,
  settings: GameplaySettings,
): CareerState;

/** Accepts a sponsor's offer (rule 9). */
export function acceptSponsor(
  state: CareerState,
  sponsor: Pick<Sponsor, 'id' | 'name' | 'effects'>,
  statuses: ReadonlyMap<StatusId, Status>,
  settings: GameplaySettings,
): CareerState;

/** Ends the career with bankruptcy when money is below the limit (rule 8). */
export function checkBankruptcy(
  state: CareerState,
  settings: GameplaySettings,
): CareerState;
```

None of these functions makes a draw.

### `percentOfRoundedDown`

- Returns `Math.floor(amount * percent / 100)`, with −0 turned into 0.
- It throws a `RangeError` when:
  - `amount` or `percent` is not a whole number;
  - `amount * percent` is not a safe integer.
- The product of two whole numbers is exact, so one division keeps the rounding
  exact.
- RUL-6 uses it for the score.

### `subscriptionsPercentChange`

1. change = `percentOfRoundedDown(subscriptions, percent)`.
2. Then by the sign of the percentage:

   | Percentage | Minimum | Change |
   |------------|---------|--------|
   | Positive | Set | `max(change, minimum)` |
   | Negative | Set | `min(change, -minimum)` |
   | 0 | Any | 0 |
3. It throws a `RangeError` when `minimum` is below 0.

The limit at 0 is left to the caller, so the function can also serve views, such as
the editor's averages in SIT-2.

### `payChoiceCost`

- Returns the state with money − cost.
- It throws a `RangeError` when the cost is below 0, or above 0 and above the
  money. The API shows such a choice locked, so reaching this is a bug. A cost of 0
  is paid at any money, below 0 too (rule 7).
- It does not check bankruptcy: a cost cannot take money below 0.

### `applyOutcome`

1. It throws a `RangeError` when the career has already ended (`endReason` is
   not null).
2. It applies each effect in its order (the table below).
3. After the last effect:
   - if an `endCareer` effect was applied, `endReason` becomes `endedByOutcome`;
   - otherwise `checkBankruptcy` runs.

### `acceptSponsor`

1. It throws a `RangeError` when the career has ended or a sponsor is active.
2. It applies the sponsor's effects in order, as `applyOutcome` does. A weekly
   effect gets `weeksLeft` = `sponsorDurationWeeks` and the source
   `{ kind: 'sponsor', sponsorId, name }`.
3. It sets `activeSponsor` to
   `{ sponsorId: sponsor.id, name: sponsor.name, weeksLeft: sponsorDurationWeeks }`.
4. It ends the career as `applyOutcome` does: an `endCareer` effect gives
   `endedByOutcome`, otherwise `checkBankruptcy` runs (rule 10).
5. When the terms end the career, the state stays as steps 2 and 3 left it:
   `activeSponsor` is set and the effects stay. The final stats count for the score,
   as after an outcome that ends the career (call 2). Decided 2026-12-13 (CAR-4).

It reads only the sponsor's `id`, `name` and `effects`. The API passes the offer
stored with the pending step, which holds no odklejka range.

### `checkBankruptcy`

- When `endReason` is null and money is below `bankruptcyLimit`, it sets
  `endReason` to `bankruptcy`. Money equal to the limit is not below it.
- RUL-3 calls it after the settlement.

### Statuses

`statuses` holds every status that the effects grant; the caller loads them. A
`grantStatus` whose status is missing from the map is a bug, and the function
throws an `Error`.

### Effects

| Effect | What changes | Limit |
|--------|--------------|-------|
| `money` | money + amount | `MONEY_MIN`–`MONEY_MAX` |
| `subscriptions` | subscriptions + amount | 0–`SUBSCRIPTIONS_MAX` |
| `subscriptionsPercent` | subscriptions + `subscriptionsPercentChange(subscriptions, percent, minimum)` | 0–`SUBSCRIPTIONS_MAX` |
| `odklejka` | odklejka + amount | `ODKLEJKA_MIN`–`ODKLEJKA_MAX` |
| `equipment` | `equipment[item]` + levels | 1–`equipment.maxLevel` |
| `grantStatus`, status not held | The status id is added at the end of `statusIds`. Each of its effects is added at the end of `activeEffects`, with `weeksLeft: null` and the source `{ kind: 'status', statusId, name }` | — |
| `grantStatus`, status held | Nothing | — |
| `endCareer` | The career ends once the whole list is applied | — |
| `growth` or `weeklyPayment` of an outcome | Added at the end of `activeEffects`: the effect without `weeks`, `weeksLeft` = `weeks`, and the source `{ kind: 'outcome', week: state.week }` | `weeks` is 1 or more, otherwise a `RangeError` |
| `growth` or `weeklyPayment` of a sponsor | Added at the end of `activeEffects`: `weeksLeft` = `sponsorDurationWeeks`, and the source `{ kind: 'sponsor', sponsorId, name }` | — |

### Taking a choice (CAR-3), for orientation

1. `before` = the stats.
2. `payChoiceCost(state, choice.cost)`.
3. The outcome:
   - for a rolled choice, `rollCheck` (RUL-1) gives the tier, and the outcome is
     `choice.outcomes[tier]`;
   - for a choice without a roll, it is `choice.outcome`.
4. `applyOutcome(state, outcome.effects, statuses, settings)`.
5. `after` = the stats, and `ending` = `endReason`: null, `endedByOutcome` or
   `bankruptcy`. These fill `OutcomeStep.before`, `after` and `ending`.

## Edge cases

| Case | Result |
|------|--------|
| A loss of more subscriptions than the player has | Subscriptions stop at 0 |
| A gain past 10 000 000 subscriptions, by an amount or a percentage | Subscriptions stop at 10 000 000 |
| A money change past 100 000 000 zł or below −100 000 000 zł | Money stops at the limit; below 0, bankruptcy is checked as usual |
| A percentage loss at 0 subscriptions | No change, and 0, not −0 |
| An equipment change past the maximum level, or below level 1 | The level stops at the limit |
| A money loss that ends exactly at the bankruptcy limit | The career goes on: the money is not below the limit |
| A money loss on a career with money below 0 already | Allowed; bankruptcy is checked after the outcome |
| `endCareer` together with other effects | All effects apply, then the career ends as `endedByOutcome` |
| A weekly effect of an outcome with `weeks` 0 | `RangeError` |
| `applyOutcome` or `acceptSponsor` on an ended career | `RangeError` |
| `acceptSponsor` while a sponsor is active | `RangeError` |
| A status that the map does not hold | `Error` |

## Test cases

### The career of the mockups

The mockups show week 14: the duel, then the settlement. The tests call this state
`duelState`:

```ts
const duelState: CareerState = {
  week: 14,
  stats: {
    money: 1850,
    subscriptions: 320,
    odklejka: 35,
    equipment: { microphone: 2, camera: 1, computer: 4, monitor: 1 },
  },
  activeEffects: [
    {
      effect: { kind: 'weeklyPayment', amount: 300 },
      weeksLeft: 2,
      source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' },
    },
  ],
  statusIds: [],
  activeSponsor: { sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 2 },
  endReason: null,
};
```

### `applyOutcome`: the outcomes of the duel situation

Every case starts from `duelState` and uses `DEFAULT_SETTINGS`. The effects are
those of the duel situation in the shared tests (`game-api.test.ts`).

| Choice and tier | Effects | Result |
|-----------------|---------|--------|
| Duel, critical success | +30%, at least +40 | Subscriptions 416 |
| Duel, success | +14%, at least +18 | Subscriptions 364 (mockup: "320 → 364") |
| Duel, failure | −5% | Subscriptions 304 |
| Duel, critical failure | −15%; odklejka +10 | Subscriptions 272, odklejka 45 |
| Ignore, no roll | −2% | Subscriptions 313 (−6.4 rounds down to −7) |
| Gala, failure | −300 zł | Money 1550 |
| Gala, critical failure | End of career | `endReason: 'endedByOutcome'`; stats unchanged |

Everything the table does not name stays as in `duelState`.

### `subscriptionsPercentChange`

| Subscriptions | Percentage | Minimum | Change | After the limit | Source |
|---------------|------------|---------|--------|-----------------|--------|
| 320 | 14 | 18 | 44 | 364 | `03`, mockup |
| 330 | −5 | — | −17 | 313 | `03` |
| 100 | 14 | 18 | 18 | 118 | `03` |
| 0 | 8 | 10 | 10 | 10 | Minimum from nothing |
| 40 | −2 | — | −1 | 39 | Safe choice, `03` |
| 1 | −15 | — | −1 | 0 | Limit at 0 |
| 0 | −5 | — | 0 | 0 | No −0 |
| 50 | −5 | 10 | −10 | 40 | Minimum of a loss |
| 320 | 0 | 18 | 0 | 320 | Percentage 0 |
| 100 | 10 | −1 | `RangeError` | — | Negative minimum |

### `percentOfRoundedDown`

| Amount | Percentage | Result |
|--------|------------|--------|
| 320 | 14 | 44 |
| 330 | −5 | −17 |
| 17 200 | 140 | 24 080 (the score example of `05`) |
| 0 | −5 | 0, not −0 |
| 1.5 | 10 | `RangeError` |
| 2^53 | 2 | `RangeError` |

### Limits

Each case is one effect on `duelState`, with the stat set as shown.

| Before | Effect | After |
|--------|--------|-------|
| Subscriptions 10 | Subscriptions −20 | 0 |
| Odklejka 97 | Odklejka +7 | 100 |
| Odklejka 3 | Odklejka −5 | 0 |
| Microphone 5 | Microphone +1 | 5 |
| Computer 1 | Computer −1 | 1 |
| Camera 1 | Camera +2 | 3 |
| Money 100 | Money −300 | −200; the career goes on |
| Subscriptions 9 999 990 | Subscriptions +50 | 10 000 000 |
| Subscriptions 9 000 000 | Subscriptions +20% | 10 000 000, not 10 800 000 |
| Money 99 999 900 | Money +300 | 100 000 000 |
| Money −99 999 900 | Money −300 | −100 000 000; the career ends with `bankruptcy` |

### Bankruptcy and the endings

| Money before | Effects | Money after | `endReason` |
|--------------|---------|-------------|-------------|
| −900 | −300 zł | −1200 | `bankruptcy` |
| −700 | −300 zł | −1000 | null: at the limit, not below it |
| −900 | −300 zł; end of career | −1200 | `endedByOutcome` (call 3) |

`applyOutcome` on a state whose `endReason` is `bankruptcy` throws a `RangeError`.

### The order of effects (call 1)

| Before | Effects in this order | After |
|--------|-----------------------|-------|
| Subscriptions 100 | +50; +10% | 165 |
| Subscriptions 100 | +10%; +50 | 160 |
| Odklejka 95 | +10; −10 | 90 |

### Weekly effects of an outcome

- In week 5, `{ kind: 'growth', percent: 50, weeks: 4 }` adds
  `{ effect: { kind: 'growth', percent: 50 }, weeksLeft: 4, source: { kind: 'outcome', week: 5 } }`.
- In week 14, `{ kind: 'weeklyPayment', amount: -100, weeks: 2 }` adds
  `{ effect: { kind: 'weeklyPayment', amount: -100 }, weeksLeft: 2, source: { kind: 'outcome', week: 14 } }`.
- `weeks: 0` throws a `RangeError`.

### Statuses

The map holds the status of the shared tests:
`{ id: 'partner-network', name: 'Sieć Partnerów Streamu', description: 'Jesteś w sieci partnerskiej.', effects: [{ kind: 'weeklyPayment', amount: 150 }] }`.

- `grantStatus` for `partner-network` on `duelState`:
  - `statusIds` becomes `['partner-network']`;
  - `activeEffects` keeps the sponsor's payment and adds, at the end,
    `{ effect: { kind: 'weeklyPayment', amount: 150 }, weeksLeft: null, source: { kind: 'status', statusId: 'partner-network', name: 'Sieć Partnerów Streamu' } }`.
- The same effect on that result changes nothing (call 4).
- A `grantStatus` for an id that the map does not hold throws an `Error`.

### Sponsors

The sponsor is Energetyk Byk of the mockups:
`{ id: 'byk', name: 'Energetyk Byk', description: '…', odklejka: { from: 40, to: 100 }, effects: [{ kind: 'weeklyPayment', amount: 300 }, { kind: 'odklejka', amount: 5 }] }`.

The career is in week 12, with money 1000, 300 subscriptions, odklejka 45, no
sponsor and no active effects.

`acceptSponsor` with `DEFAULT_SETTINGS`, where the sponsor duration is 4, returns:
- odklejka 50;
- money still 1000: the payment comes in each settlement;
- `activeEffects`:
  `[{ effect: { kind: 'weeklyPayment', amount: 300 }, weeksLeft: 4, source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' } }]`;
- `activeSponsor`: `{ sponsorId: 'byk', name: 'Energetyk Byk', weeksLeft: 4 }`.

The same call on `duelState`, where a sponsor is active, throws a `RangeError`.

A sponsor with `{ kind: 'money', amount: -1200 }`, accepted at money 100,
leaves money at −1100 and `endReason: 'bankruptcy'` (rule 10).

### `payChoiceCost`

| Money | Cost | Result |
|-------|------|--------|
| 500 | 200 | Money 300 |
| 500 | 0 | Unchanged |
| −200 | 0 | Unchanged: a free choice is open at any money |
| 100 | 200 | `RangeError` |
| 500 | −1 | `RangeError` |
| −200 | 50 | `RangeError` |

## Not in RUL-2

- The weekly settlement, and the weeks left of effects and of the sponsor going
  down: RUL-3.
- When a sponsor is offered, and which one: RUL-5.
- The locks of a choice (odklejka range, required status, money): CAR-2 and CAR-3.
- Buying equipment (CAR-4). The next level of an item at level L costs
  `upgradePrices[L - 1]`. It can be bought only below the maximum level and only
  with enough money, so it never takes money below 0 (`02`).
- The views of effects (`EffectView`, with status names and durations): CAR-2.
