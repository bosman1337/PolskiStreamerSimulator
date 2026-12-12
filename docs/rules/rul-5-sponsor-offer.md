# RUL-5 — The sponsor check

Part of [13-rules.md](../13-rules.md). This is task RUL-5 of `11-backlog.md`. It
covers:
- the right weeks;
- the chance;
- the odklejka range;
- no check while a sponsor is active.

Accepting an offer is in RUL-2 (`acceptSponsor`). The sponsor's deal running out is
in RUL-3.

Sources:
- `05-career.md`: sponsors;
- `02-core-loop.md`: the week sequence, step 1;
- `03-stats-and-dice.md`: the defaults (75%, every 4 weeks, 4 weeks);
- the mockups (`mockups/index.html`): the offer of Energetyk Byk;
- `@pss/shared`: `Sponsor`, `SponsorOfferStep`, `GameplaySettings`.

## Rules (decided)

1. The sponsor check comes at the start of the week, before the week's situation
   (`02`, step 1). It happens in the weeks that are a multiple of
   `sponsorIntervalWeeks`: weeks 4, 8, 12, … by default (`05`).
2. No check happens while a sponsor is active (`05`, "one at a time").
3. The check makes an offer with the chance `sponsorChancePercent` (75% by default).
   The offer is not guaranteed (`05`).
4. The offer is drawn at random from the sponsors whose odklejka range contains the
   player's odklejka, both ends included. Every such sponsor has the same chance
   (`05`).
5. The player accepts or declines the offer without a roll (`05`). The answer is
   CAR-4's; accepting it is RUL-2's.

## Architect's calls

These fill gaps in the documents. They were reported to the owner through
chief-of-staff on 2026-12-12.

1. The chance comes first, then the sponsor. A week with no matching sponsor still
   takes the chance draw, so the number of draws depends only on the week and the
   result of the chance.
2. A declined offer leaves nothing behind. The next check comes after
   `sponsorIntervalWeeks` weeks, as the mockups say ("Następna oferta może przyjść
   za 4 tygodnie"), and it may offer the same sponsor again.
3. The candidates keep the order in which the caller passes the sponsors, sorted by
   id, as in RUL-4.

The last week (52 by default) is a multiple of 4 and has a check like any other.
A sponsor accepted then counts in that week's settlement only.

## Functions

```ts
import type { CareerState, GameplaySettings, Sponsor } from '@pss/shared';
import type { Random } from './random.js';

/** The sponsor check of the current week: the offered sponsor, or null. */
export function drawSponsorOffer(
  sponsors: readonly Sponsor[],
  state: CareerState,
  settings: GameplaySettings,
  random: Random,
): Sponsor | null;
```

### `drawSponsorOffer`

`sponsors` holds the sponsors that can be offered. A removed sponsor stays in its
table with `deletedAt` set (ADM-3), and the caller leaves it out.

1. It throws a `RangeError` when:
   - the career has ended;
   - `week` is outside 1–`careerLengthWeeks`.
2. It returns null, with no draw, when:
   - `week` is not a multiple of `sponsorIntervalWeeks`;
   - or `activeSponsor` is not null.
3. Draw 1, the chance. When `random.int(1, 100) > sponsorChancePercent`, it returns
   null.
4. The candidates are the sponsors with `odklejka.from <= odklejka <=
   odklejka.to`, in the order given. With none, it returns null without another
   draw.
5. Draw 2, the sponsor: it returns the candidate at `random.int(0, n − 1)`, even
   when there is a single candidate.

**Draws:**

| Situation | Draws |
|-----------|-------|
| Not a check week, or a sponsor active | None |
| The chance fails, or no sponsor matches | One |
| An offer | Two |

The caller builds the `SponsorOfferStep` from the sponsor:
- `sponsor`: its id, name and description;
- `effects`: the views of its effects;
- `durationWeeks`: `sponsorDurationWeeks`.

## Edge cases

| Case | Result |
|------|--------|
| Week 5, or any week that is not a multiple of the interval | null, with no draw |
| A sponsor is active | null, with no draw |
| Player's odklejka at an end of a sponsor's range | The sponsor is a candidate |
| No sponsor matches the player's odklejka | null, after the chance draw |
| No sponsors at all | null, after the chance draw |
| `sponsorChancePercent` 0 | null, after one draw |
| `sponsorChancePercent` 100 | An offer whenever a sponsor matches |
| The last week | A check like any other |
| An ended career, or a week outside 1–`careerLengthWeeks` | `RangeError` |

With the defaults, the deal of a sponsor accepted in week 8 counts in weeks 8–11.
It ends with the settlement of week 11 (RUL-3), so week 12 has a check again.

## Test cases

All cases use `DEFAULT_SETTINGS` unless they say otherwise: a chance of 75% every
4 weeks.

The sponsors are passed sorted by id. Their effects do not matter here.

| Id | Name | Odklejka |
|----|------|----------|
| `byk` | Energetyk Byk | 40–100 |
| `fotele-kregoslup` | Fotele Kręgosłup | 0–60 |
| `wypas-vpn` | WypasVPN | 0–30 |

The career has no active sponsor unless a case says otherwise.

| # | Week | Odklejka | Other | Script | Result |
|---|------|----------|-------|--------|--------|
| 1 | 4 | 50 | — | [75, 1] | `fotele-kregoslup`. 75 is within the chance, and the candidates are `byk` and `fotele-kregoslup` |
| 2 | 4 | 50 | — | [76] | null: the chance fails |
| 3 | 4 | 50 | — | [1, 0] | `byk` |
| 4 | 5 | 50 | — | none | null: not a check week |
| 5 | 8 | 50 | Energetyk Byk active, `weeksLeft` 1 | none | null: a sponsor is active |
| 6 | 12 | 35 | — | [10, 0] | `fotele-kregoslup`, the only candidate |
| 7 | 12 | 100 | — | [10, 0] | `byk`, the only candidate |
| 8 | 16 | 30 | — | [10, 1] | `wypas-vpn`. 30 is the end of its range, and the candidates are `fotele-kregoslup` and `wypas-vpn` |
| 9 | 16 | 40 | — | [10, 0] | `byk`. 40 is the start of its range |
| 10 | 4 | 50 | Only `wypas-vpn` | [10] | null: no sponsor matches |
| 11 | 4 | 50 | No sponsors | [10] | null |
| 12 | 52 | 50 | — | [10, 0] | `byk`: the last week has a check |
| 13 | 4 | 50 | `sponsorChancePercent` 0 | [1] | null |
| 14 | 4 | 50 | `sponsorChancePercent` 100 | [100, 0] | `byk` |
| 15 | 6 | 50 | `sponsorIntervalWeeks` 3 | [10, 0] | `byk`: week 6 is a multiple of 3 |

`drawSponsorOffer` throws a `RangeError`:
- on a career whose `endReason` is `endedByOutcome`;
- in week 0;
- in week 53.

## Not in RUL-5

- Showing the offer and the player's answer: CAR-2 and CAR-4.
- Accepting the offer (its effects and the active sponsor): RUL-2.
- The deal running out: RUL-3.
- The sponsor list and its odklejka ranges in the admin panel: ADM-3 and ADM-6.
