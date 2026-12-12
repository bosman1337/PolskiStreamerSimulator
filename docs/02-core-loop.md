# 02 — Core loop

Status: **approved**

Every rule in this document was either stated by the owner or proposed during
design and then approved by the owner.

## Playthrough

| Item | Value | State |
|------|-------|-------|
| Shape | One streamer career of fixed length, ending with a career summary | Decided |
| Length | 52 weeks (1 in-game year). A setting. Play time is an estimate of 30–45 minutes: about 65 situations plus 52 week-end screens | Decided (52 weeks) |
| Early end: bankruptcy | Career ends when money drops below the bankruptcy limit (default −1000 zł) | Decided |
| Early end: traps | Some choices can end the career outright | Decided |
| How traps are signalled | Fully visible. Before choosing, the player sees every cost and every potential reward and penalty of each choice, including a possible end of career | Decided |
| Result | A point score, see `05-career.md` | Decided |

## Turn

One turn is one in-game week.

| Item | Value | State |
|------|-------|-------|
| Situations per week | At least one; additional ones may appear at random | Decided |
| Chance of an additional situation | 25% per week, at most one extra (≈65 situations per career). A setting | Decided |
| What a situation is | A stream moment with a decision, based on a real event from the Polish streaming scene | Decided |
| Repeats | A situation appears at most once per career, unless the pool of unused situations has run out (see below) | Decided |

### Week sequence (decided)

1. **Sponsor check.** In weeks 4, 8, 12, … the game checks for a sponsor offer
   (see `05-career.md`). If one appears, the player accepts or declines it.
2. **Situation.** The week's situation is drawn (rules in `04-events.md`) and shown:
   short text and 2–3 choices. Each choice shows everything up front: cost,
   threshold, the modifier that applies, the chance in percent, and the effects of
   each result tier.
3. **Choice and roll.** The player picks a choice. The cost is paid. The server
   rolls the d20 (see `03-stats-and-dice.md`).
4. **Outcome.** Roll, result tier and every stat change (before → after) are shown.
   If the outcome ends the career, the game goes straight to the summary.
5. **Additional situation.** With the configured chance, steps 2–4 repeat once.
6. **Weekly settlement**, in this order:
   1. subscriptions grow (formula in `03-stats-and-dice.md`),
   2. income is added: subscriptions × rate, plus weekly payments from sponsors and
      statuses,
   3. living costs are subtracted,
   4. temporary effects lose one week; expired ones are removed.
7. **Between streams.** The player may buy equipment upgrades, then starts the next
   week.
8. **End checks.** Money below the bankruptcy limit ends the career (checked after
   every outcome and after settlement). After the settlement of the last week the
   career ends normally.

### Money rules (decided)

- Buying equipment and paying the cost of a choice are possible only if the player
  has the money; neither can take money below 0.
- Money goes below 0 only through weekly living costs and penalties: those of
  outcomes, and the money effects of sponsors and statuses (decided 2026-12-12).
  Bankruptcy is checked right after a sponsor is accepted; the player sees the
  full terms first and may decline.
- Every situation must contain at least one choice with no up-front cost and no
  requirements, so the player can always act. The situation editor enforces this.
- No choice is free of consequences. The safest choice, including a choice without
  a roll, always carries at least a small penalty. The situation editor enforces
  this too.

### When the pool runs out (decided)

Every week has at least one situation (decided), so there is no empty week. If no
unused situation is eligible for the player's state, the game draws from the
eligible situations already used in this career, starting with the one used longest
ago. Only if nothing at all is eligible (which the launch content must prevent, see
the coverage view in `10-admin-panel.md`) does the week pass with the settlement
alone.

## Content volume

A 52-week career consumes about 65 situations.

| Item | Value | State |
|------|-------|-------|
| Minimum pool at launch | 100 situations | Decided |
| Target | As many as possible; the owner keeps adding situations in the panel after launch | Decided |

With 100 situations split across the odklejka scale, a career that stays on one
side has about 70 to draw from, so two such careers share most of their situations
and differ mainly in order and rolls. Variety grows with the pool.
