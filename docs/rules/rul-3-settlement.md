# RUL-3 — The weekly settlement

Part of [13-rules.md](../13-rules.md). This is task RUL-3 of `11-backlog.md`: the
weekly settlement and the end checks that follow it.

Sources:
- `02-core-loop.md`: the week sequence, steps 6 and 8, and the money rules;
- `03-stats-and-dice.md`: the growth formula, the defaults and the simulation;
- `05-career.md`: the sponsor's duration and the endings;
- the mockups (`mockups/index.html`): the end of week 14;
- `@pss/shared`: `WeeklySettlement`, `SubscriptionGrowth`, `PaymentLine`,
  `ActiveEffect` in `career.ts`.

## Rules (decided)

1. The settlement comes once a week, after the week's situations. It is skipped
   when an outcome has ended the career: the game then goes straight to the
   summary (`02`).
2. The steps, in this order (`02`):
   1. subscriptions grow;
   2. income is added: the subscriptions after the growth × the income per
      subscription, plus every weekly payment;
   3. living costs are subtracted;
   4. weekly effects lose a week, and the expired ones are removed.
3. The growth (`03`):
   1. base growth = subscriptions × the base percentage, at least the minimum
      (defaults: 2%, at least 2);
   2. the percentages of all active growth effects are added together;
   3. growth = base growth × (100% + that sum), rounded to a whole number, never
      below 0;
   4. subscriptions stop at `SUBSCRIPTIONS_MAX` (10 000 000, RUL-2 rule 3), so the
      growth is cut to what is left up to the limit.
4. Every active weekly payment counts, whatever its source: a sponsor, a status or
   an outcome. `02` names sponsors and statuses, and the catalog also allows a
   weekly payment as the outcome of a choice (`04`).
5. A weekly effect counts in every settlement while it lasts.
   - Its `weeksLeft` counts the settlements left, the current one included
     (`@pss/shared`). After the settlement it goes down by 1, and an effect at 0 is
     removed.
   - A status's effects have `weeksLeft` null: they count until the career ends.
   - The active sponsor's `weeksLeft` goes down in the same way. At 0 the sponsor
     is no longer active, and the next sponsor check may make an offer (RUL-5).
   - In the mockups, a sponsor accepted in week 12 for 4 weeks shows "jeszcze 2
     tygodnie" in week 14. It counts in weeks 12–15.
6. The end checks after the settlement (`02`, `05`):
   1. money below the bankruptcy limit ends the career as `bankruptcy`
      (`checkBankruptcy`, RUL-2);
   2. otherwise the settlement of the last week (`careerLengthWeeks`) ends it as
      `completed`.
7. The settlement may take money below 0 (`02`, RUL-2 rule 10). These do it:
   - living costs;
   - an outcome's weekly penalty;
   - the negative weekly payment of a sponsor or a status.

   Only the limits of RUL-2 rule 3 stop it: the money after the settlement stays
   within `MONEY_MIN`–`MONEY_MAX` (−100 000 000 to 100 000 000 zł).

## Architect's calls

These fill gaps in the documents.
- The owner decided call 1 on 2026-12-12, through chief-of-staff.
- The owner raised no objection to call 2.
- Calls 3 and 4 are details of the contract with CAR-3 and CAR-4.

1. The growth is rounded half up: 2.5 becomes 3. `03` rounds the growth "to a whole
   number", and one-off changes "down". Computed with whole numbers:
   - N = max(subscriptions × base percentage, minimum × 100) × (100 + sum of
     effects);
   - growth = 0 when N is 0 or less, otherwise `Math.floor((N + 5000) / 10000)`.
2. Bankruptcy in the settlement of the last week ends the career as `bankruptcy`,
   not `completed`. The bankruptcy check comes first (rule 6).
3. `expiredEffects` lists the expired effects as they were in the settlement, with
   `weeksLeft` 1, in their order.
4. The settlement does not change the week number. The next week starts when the
   player starts it, between streams (CAR-4).

## Functions

```ts
import type {
  ActiveEffect,
  CareerState,
  GameplaySettings,
  SubscriptionGrowth,
  WeeklySettlement,
} from '@pss/shared';

/** The subscription growth of one settlement (rule 3, call 1). */
export function subscriptionGrowth(
  subscriptions: number,
  activeEffects: readonly ActiveEffect[],
  settings: GameplaySettings,
): SubscriptionGrowth;

/** Settles the career's current week. */
export function settleWeek(
  state: CareerState,
  settings: GameplaySettings,
): { state: CareerState; settlement: WeeklySettlement };
```

Neither function makes a draw.

### `subscriptionGrowth`

| Field | Value |
|-------|-------|
| `before` | `subscriptions` |
| `basePercent` | `settings.baseGrowthPercent` |
| `baseGrowth` | `max(subscriptions × baseGrowthPercent, baseGrowthMinimum × 100) / 100`. It is shown on screen and may be a fraction: 7.28 at 364 subscriptions. The growth is not computed from it |
| `effectsPercent` | The `percent` of every active `growth` effect, added together; 0 when there are none |
| `growth` | Call 1, cut so that `after` is at most `SUBSCRIPTIONS_MAX` (rule 3) |
| `after` | `before + growth` |

### `settleWeek`

1. It throws a `RangeError` when:
   - the career has ended (`endReason` is not null);
   - `week` is outside 1–`careerLengthWeeks`.
2. `subscriptions` = `subscriptionGrowth(stats.subscriptions, activeEffects,
   settings)`.
3. `subscriptionIncome` = `subscriptions.after × incomePerSubscription`.
4. `payments` holds one `PaymentLine` `{ source, amount }` for each active
   `weeklyPayment` effect, in the order of `activeEffects`.
5. `money.after` = `money.before + subscriptionIncome + the payments − livingCosts`,
   cut to `MONEY_MIN`–`MONEY_MAX` (rule 7). The sum is cut once, not line by line.
   When the cut applies, the lines no longer add up to the change; that only
   happens at a limit, 100 million zł away from 0.
6. The effects:
   - an effect with `weeksLeft` 1 leaves `activeEffects` and goes to
     `expiredEffects`;
   - any other number goes down by 1;
   - null stays null.
7. The active sponsor is removed when its `weeksLeft` is 1. Otherwise its
   `weeksLeft` goes down by 1.
8. `checkBankruptcy` (RUL-2) runs. If `endReason` is still null and `week` is
   `careerLengthWeeks`, `endReason` becomes `completed`.
9. It returns:
   - the state with the new subscriptions, money, effects, sponsor and
     `endReason`;
   - the settlement `{ week, subscriptions, incomePerSubscription,
     subscriptionIncome, payments, livingCosts, money, expiredEffects }`.

The caller keeps the settlement for the between-streams step and, when the career
ends, for the summary (`lastSettlement`).

## Edge cases

| Case | Result |
|------|--------|
| 0 subscriptions | The base growth is the minimum: +2 |
| Growth effects that add up to −100% or less | Growth 0 |
| No active effects | `effectsPercent` 0, `payments` empty, `expiredEffects` empty |
| Money below 0 before the settlement | The settlement goes on as usual. Only money below the limit ends the career |
| Money that ends exactly at the limit | The career goes on |
| The last week, money below the limit after the settlement | `bankruptcy` (call 2) |
| A growth that would pass 10 000 000 subscriptions | Cut: subscriptions stop at 10 000 000, and `growth` is what was added |
| Money past 100 000 000 zł, or below −100 000 000 zł, after the settlement | Money stops at the limit; below the bankruptcy limit the career ends as usual |
| An effect with `weeksLeft` 1 | It counts in this settlement, then is removed and listed in `expiredEffects` |
| A status's effect | It counts in every settlement and never expires |
| An active sponsor with `weeksLeft` 1 | Its payment counts, then `activeSponsor` becomes null |
| An ended career | `RangeError` |
| Week 0, or a week after `careerLengthWeeks` | `RangeError` |

## Test cases

All cases use `DEFAULT_SETTINGS`.

### The end of week 14 (mockups)

The state is `duelState` of RUL-2 after the duel's success: 364 subscriptions,
everything else as in `duelState`. Like the mockup, it has the 200 zł of living costs
of version 1; with the 130 zł of version 2 the money would end at 2 762 zł.
`settleWeek` returns this settlement:

| Field | Value | Mockup |
|-------|-------|--------|
| `week` | 14 | "Koniec tygodnia 14" |
| `subscriptions` | `{ before: 364, basePercent: 2, baseGrowth: 7.28, effectsPercent: 0, growth: 7, after: 371 }` | "364 → 371" |
| `incomePerSubscription` | 2 | — |
| `subscriptionIncome` | 742 | "+742 zł" |
| `payments` | `[{ source: { kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' }, amount: 300 }]` | "Sponsor: Energetyk Byk +300 zł" |
| `livingCosts` | 200 | "Koszty życia −200 zł" |
| `money` | `{ before: 1850, after: 2692 }` | "1 850 → 2 692 zł" |
| `expiredEffects` | `[]` | — |

The new state has:
- week 14;
- 371 subscriptions and 2692 zł;
- the sponsor's payment with `weeksLeft` 1;
- the active sponsor with `weeksLeft` 1;
- `endReason` null.

### `subscriptionGrowth`

| Subscriptions | Growth effects | `baseGrowth` | `growth` | Why |
|---------------|----------------|--------------|----------|-----|
| 10 | — | 2 | 2 | `03` |
| 10 | +50 | 2 | 3 | `03` |
| 10 | −50 | 2 | 1 | `03` |
| 125 | — | 2.5 | 3 | Half up (call 1) |
| 25 | — | 2 | 2 | 0.5 is below the minimum |
| 100 | +50, −20 | 2 | 3 | 2 × 130% = 2.6 |
| 100 | −150 | 2 | 0 | Never below 0 |
| 0 | — | 2 | 2 | The minimum |
| 0 | −50 | 2 | 1 | Half of the minimum |
| 364 | +50 | 7.28 | 11 | 10.92 |
| 1000 | +25 | 20 | 25 | — |
| 9 999 990 | — | 199 999.8 | 10 | 200 000 by call 1, cut at 10 000 000 (rule 3) |

### The limits (RUL-2 rule 3)

A career near both limits, with no active effects: 9 999 990 subscriptions and
90 000 000 zł, in week 20. `settleWeek` gives:

| Field | Value |
|-------|-------|
| `subscriptions` | `{ before: 9999990, basePercent: 2, baseGrowth: 199999.8, effectsPercent: 0, growth: 10, after: 10000000 }` |
| `subscriptionIncome` | 20 000 000: 10 000 000 × 2 zł |
| `payments` | `[]` |
| `livingCosts` | 200 |
| `money` | `{ before: 90000000, after: 100000000 }`: the sum 109 999 800 is cut at the limit |

The career goes on: the limits never end it.

### Effects running out

Start from `duelState` with 364 subscriptions, in week 14. It has these four
active effects, in this order:

1. `{ kind: 'growth', percent: 50 }`, `weeksLeft` 1, source
   `{ kind: 'outcome', week: 11 }`;
2. `{ kind: 'weeklyPayment', amount: 150 }`, `weeksLeft` null, source
   `{ kind: 'status', statusId: 'partner-network', name: 'Sieć Partnerów Streamu' }`;
3. `{ kind: 'weeklyPayment', amount: -100 }`, `weeksLeft` 3, source
   `{ kind: 'outcome', week: 13 }`;
4. `{ kind: 'weeklyPayment', amount: 300 }`, `weeksLeft` 1, source
   `{ kind: 'sponsor', sponsorId: 'byk', name: 'Energetyk Byk' }`.

The active sponsor is Energetyk Byk with `weeksLeft` 1.

`settleWeek` gives:

| What | Value |
|------|-------|
| Growth | 11: the +50% still counts. 375 subscriptions |
| `payments` | 150 (the status), −100 (the outcome), 300 (the sponsor) |
| Money | 1850 + 750 + 350 − 200 = 2750 |
| `activeEffects` | The status's payment (`weeksLeft` null) and the outcome's payment (`weeksLeft` 2) |
| `expiredEffects` | The +50% growth and the sponsor's payment, both with `weeksLeft` 1 |
| `activeSponsor` | null |

### Bankruptcy and the end of the career

The hard start with no effects at all:
- 0 zł, 10 subscriptions, from week 1;
- nothing but settlements, the test moving to the next week as CAR-4 does.

| Week | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|------|---|---|---|---|---|---|---|
| Subscriptions after | 12 | 14 | 16 | 18 | 20 | 22 | 24 |
| Money after | −176 | −348 | −516 | −680 | −840 | −996 | −1148 |

The career ends with `bankruptcy` in the settlement of week 7. These are the 200 zł
of living costs of version 1, the test fixtures; with the 130 zł of version 2 the same
career goes bankrupt in week 12.

| State before the settlement | `endReason` after it |
|-----------------------------|----------------------|
| Week 3, 10 subscriptions, −824 zł, no effects | null: money ends at −1000, the limit |
| Week 51, `duelState` with 364 subscriptions | null |
| Week 52, `duelState` with 364 subscriptions, no effects, no sponsor | `completed` |
| Week 52, the same with −2000 zł (−1458 after) | `bankruptcy` (call 2) |

`settleWeek` throws a `RangeError`:
- on a state whose `endReason` is `endedByOutcome`;
- in week 0;
- in week 53.

## Not in RUL-3

- Buying equipment between streams and starting the next week: CAR-4.
- Keeping the settlement for the between-streams step and the summary: CAR-3 and
  CAR-4.
- The score of a finished career: RUL-6.
