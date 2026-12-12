# 15 — Balance simulation

Status: **report** of task RUL-8 (`11-backlog.md`, Sprint 3), written by the Architect
on 2026-12-12. It changes no setting: the decisions at the end are the owner's.

The simulation plays careers on the rules module (`source/apps/api/src/rules`,
[13-rules.md](13-rules.md)) and reports, per starting point, how many careers go
bankrupt and how they score. It replaces the rough model behind the "Simulation check"
of [03-stats-and-dice.md](03-stats-and-dice.md), and it does not confirm that check's
numbers.

## How to run it

From `source/`:

```
pnpm --filter @pss/api simulate:balance --careers 20000
```

| Option | Meaning | Default |
|--------|---------|---------|
| `--careers <n>` | Careers per starting point and kind of content | 2 000 |
| `--seed <n>` | Seed of every draw; the same seed plays the same careers | 1 |
| `--settings <file>` | Gameplay settings as JSON, in the shape of `GameplaySettings` | Version 1, read from the seed migration |
| `--player <rule>` | `bestAverage` or `random` (see "The model") | `bestAverage` |
| `--reserve <zł>` | Money the player keeps when it buys equipment | 0 |

- The report is Markdown, on the standard output.
- Version 1 is read from the migration `20261212020000_seed_settings`, so a run checks
  what every environment starts with. To check other values, save them as JSON and pass
  `--settings`.
- 2 000 careers take under a minute, 20 000 about seven minutes.
- It is a development tool in `apps/api/src/simulation/`. Node.js runs it from the
  TypeScript source (`scripts/register-source.mjs` resolves the workspace imports), and
  the build leaves it out.
- Run it again after every change of the defaults or of the rules (CNT-3 does so after
  the playtests), and update this page.

## The model

- **Rules.** The week of [02-core-loop.md](02-core-loop.md), played only with the
  module's functions: the sponsor check, the situation, the choice and its cost, the
  check, the outcome, the extra situation and the settlement, then equipment between
  streams and the end checks. The score is the module's.
- **Content.** 256 typical situations with two rolled choices each. A choice is one of
  the four situation types at one of the four difficulties, with the typical effects of
  `03-stats-and-dice.md`, and there is a situation for every pair. There are no
  sponsors, statuses or odklejka effects: the documents give no typical ones. The
  simulation plays them when content has them.
- **Money penalties.** The second table of a run adds −100 zł to every failure and
  −300 zł to every critical failure, as the old check did.
- **The player** (builder's call):
  - `bestAverage` takes the choice with the best average change of subscriptions over
    the 20 faces of the die, with its equipment. It does not weigh money.
  - `random` takes any choice it can, each with the same chance.
  - Between streams it buys the cheapest missing equipment level while the money
    covers it, as in the old check, but keeps `--reserve` zł.
  - It accepts a sponsor offer unless the offer ends the career or bankrupts it.
- **Accuracy.** At 20 000 careers a share moves by less than one percentage point
  between seeds. A second model, written from the documents and not from the module,
  gave the same shares within 2 points, so the module plays the documented rules.

## Results with the defaults

Version 1, 20 000 careers per starting point, player `bestAverage`, seed 1.

### Bankruptcy only through living costs

| Result | Laptop w pokoju u rodziców (hard, ×2) | Odłożone z magazynu (normal, ×1.4) | Bogaci starzy (easy, ×1) |
|--------|---|---|---|
| Careers ending in bankruptcy | 75.0% (median week 8) | 23.4% (median week 14) | 0.4% (median week 27) |
| Subscriptions at the end, median | 56 | 282 | 601 |
| Subscriptions at the end, best 10% | 419 | 920 | 2 119 |
| Money at the end, median | −1 030 zł | 1 242 zł | 3 746 zł |
| Careers ending with every item at the top level | 0.2% | 0.8% | 8.3% |
| Score before the multiplier, median | 1 420 | 12 568 | 20 242 |
| Score with the multiplier, median | 2 840 | 17 595 | 20 242 |
| Score with the multiplier, best 10% | 30 828 | 33 972 | 43 842 |
| Multiplier that would even out the medians | ×14.25 | ×1.61 | ×1.00 |

### With money penalties: −100 zł on a failure, −300 zł on a critical failure

| Result | Laptop w pokoju u rodziców (hard, ×2) | Odłożone z magazynu (normal, ×1.4) | Bogaci starzy (easy, ×1) |
|--------|---|---|---|
| Careers ending in bankruptcy | 97.6% (median week 5) | 83.0% (median week 8) | 27.4% (median week 16) |
| Subscriptions at the end, median | 36 | 68 | 474 |
| Subscriptions at the end, best 10% | 82 | 467 | 1 915 |
| Money at the end, median | −1 056 zł | −1 040 zł | 2 610 zł |
| Careers ending with every item at the top level | 0.1% | 0.4% | 6.5% |
| Score before the multiplier, median | 790 | 2 500 | 17 568 |
| Score with the multiplier, median | 1 580 | 3 500 | 17 568 |
| Score with the multiplier, best 10% | 3 020 | 22 934 | 40 586 |
| Multiplier that would even out the medians | ×22.24 | ×7.03 | ×1.00 |

Other players, 10 000 careers each. Careers ending in bankruptcy, living costs only /
with money penalties:

| Player | Hard | Normal | Easy |
|--------|------|--------|------|
| `random` | 81.3% / 98.1% | 34.4% / 88.8% | 0.3% / 30.8% |
| `bestAverage`, keeping 1 000 zł | 74.6% / 97.6% | 5.0% / 66.3% | 0.4% / 26.3% |

### Against the old check

| Result (hard / normal / easy) | Old check | Rules module |
|-------------------------------|-----------|--------------|
| Bankruptcy, living costs only | about 10% / 0% / 0% | 75.0% / 23.4% / 0.4% |
| Bankruptcy with money penalties | about 45–55% / 5–10% / under 1% | 97.6% / 83.0% / 27.4% |
| Subscriptions at the end, median | about 350 / 400 / 650 | 56 / 282 / 601 |
| Every item at the top level | about 1% / 2% / 15% | 0.2% / 0.8% / 8.3% |
| Score before the multiplier, median | about 15 800 / 17 400 / 24 000 | 1 420 / 12 568 / 20 242 |
| Multiplier that evens out the medians | about ×1.5 / ×1.4 / ×1 | ×14.25 / ×1.61 / ×1 |

### What it means

- **The hard start goes bankrupt in three careers out of four**, around week 8. At 10
  subscriptions it earns 20 zł a week against 200 zł of living costs, and its debt
  passes the −1 000 zł limit before it reaches the 100 subscriptions at which income
  covers the costs. The old check made this danger rare and early; it is the usual
  end.
- **The normal start goes bankrupt in a quarter of careers** because the player spends
  the 1 500 zł on equipment at once and is left without a buffer. Keeping 1 000 zł
  brings that to 5%, but a real player is likely to buy early too, so the defaults
  should survive it.
- **A money penalty on every failure is fatal**: even the easy start goes bankrupt in
  about a quarter of careers. In the first weeks most checks fail, so the penalties
  come on top of the living costs when the player is weakest.
- **The multipliers rest on the old numbers.** The median hard career scores 1 420
  before the multiplier, against 20 242 on the easy start: no sensible multiplier
  evens that out.
- **The player matters less than the economy.** A player that picks at random goes
  bankrupt somewhat more often (34% on the normal start instead of 23%). Keeping money
  when buying equipment saves the normal start but not the hard one, which has nothing
  to keep.

## A rules bug it found

`payChoiceCost` refused even a free choice once the money was below 0, which living
costs make common, so a career in debt could take no choice at all.
`02-core-loop.md` gives every situation a free choice with no requirements, so that the
player can always act. Fixed with this task: a choice that costs 0 is open at any money
([rules/rul-2-effects.md](rules/rul-2-effects.md), rule 7). The career tasks (CAR) lock
choices by the same rule.

## Decisions for the owner

The defaults are unchanged. The options below were checked with the simulation (10 000
careers per starting point, `bestAverage`; hard / normal / easy). "Today" is the run
above.

| Option | Changes | Bankruptcy, living costs only | With money penalties | Score before the multiplier, median | Multiplier that evens out the medians |
|--------|---------|-------------------------------|----------------------|-------------------------------------|---------------------------------------|
| Today | — | 75.0% / 23.4% / 0.4% | 97.6% / 83.0% / 27.4% | 1 420 / 12 568 / 20 242 | ×14.25 / ×1.61 / ×1 |
| A | Living costs 200 → 130 zł | 10.3% / 0.1% / 0.0% | 84.4% / 47.7% / 8.2% | 12 512 / 15 736 / 21 962 | ×1.76 / ×1.40 / ×1 |
| B | Living costs 200 → 150 zł, hard start 10 → 25 subscriptions | 9.5% / 1.3% / 0.0% | 83.4% / 58.8% / 10.5% | 12 678 / 15 122 / 21 420 | ×1.69 / ×1.42 / ×1 |
| C | Bankruptcy limit −1 000 → −2 000 zł, hard start 10 → 30 subscriptions | 9.7% / 4.0% / under 0.1% | 74.3% / 58.7% / 12.9% | 11 256 / 13 504 / 20 000 | ×1.78 / ×1.48 / ×1 |

1. **The economy of the first weeks.** Recommended: **A**. One value brings the
   bankruptcies from living costs back to what `03-stats-and-dice.md` promised (about
   10% / 0% / 0%) and leaves the starting points as they are. B and C reach similar
   numbers but change the hard start, and C doubles the debt the game allows. Keeping
   today's values makes the hard start a lottery that three careers out of four lose.
2. **The difficulty multipliers.** Recommended: keep **×2 / ×1.4 / ×1**. With A, a
   multiplier that only evens out the medians would be about ×1.76 / ×1.40 / ×1 (the
   old check estimated ×1.5 / ×1.4). The hard start then keeps the premium for its
   risk that the owner wanted: its median with the multiplier is 25 024 against 21 962
   on the easy start. The best 10% of careers still end close together (43 096 /
   39 883 / 46 278 with the multiplier), so no start is the only sensible choice for
   the ranking. Without a change to the economy no multiplier helps: the hard start
   would need ×14.
3. **Money penalties in content.** Even with A, a money penalty on every failure
   bankrupts 84.4% / 47.7% / 8.2% of careers. Recommended: give −100 / −300 zł to the
   failures of risky choices, not to every choice, and say so in the writing guide of
   [04-events.md](04-events.md). CNT-3 runs the simulation again on the real content.

A decision is applied as a new settings version, and the simulation is then run on that
version.
