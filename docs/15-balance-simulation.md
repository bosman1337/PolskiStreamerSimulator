# 15 — Balance simulation

Status: **report** of task RUL-8 (`11-backlog.md`, Sprint 3), written by the Architect
on 2026-12-12. The owner's decisions at the end were applied the same day as version 2
of the gameplay settings; the results are of version 2, with those of version 1 kept
as the record of why it changed.

The simulation plays careers on the rules module (`source/apps/api/src/rules`,
[13-rules.md](13-rules.md)) and reports, per starting point, how many careers go
bankrupt and how they score. It replaced the rough model behind the first "Simulation
check" of [03-stats-and-dice.md](03-stats-and-dice.md), whose numbers it did not
confirm; that section now shows its results.

## How to run it

From `source/`:

```
pnpm --filter @pss/api simulate:balance --careers 20000
```

| Option | Meaning | Default |
|--------|---------|---------|
| `--careers <n>` | Careers per starting point and kind of content | 2 000 |
| `--seed <n>` | Seed of every draw; the same seed plays the same careers | 1 |
| `--settings <file>` | Gameplay settings as JSON, in the shape of `GameplaySettings` | The newest version, read from the settings migrations |
| `--player <rule>` | `bestAverage` or `random` (see "The model") | `bestAverage` |
| `--reserve <zł>` | Money the player keeps when it buys equipment | 0 |

- The report is Markdown, on the standard output.
- The settings are read from the migrations that write a settings version, listed in
  `settings-source.ts`: version 1 in full from `20261212020000_seed_settings`, then the
  values each later one changes, merged the way the database merges them. A run checks
  what a new environment starts with. To check other values, save them as JSON and
  pass `--settings`.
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
- **Money penalties.** The second table of a run adds −100 zł to the failure and
  −300 zł to the critical failure of each risky choice, one with a threshold of 16 or
  more: the most the writing guide of [04-events.md](04-events.md) allows. The results
  of version 1 below put them in every choice, as the old check did; that was the tool
  of RUL-8 (commit `838560a`).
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

Version 2 (living costs 130 zł), 20 000 careers per starting point, player
`bestAverage`, seed 1.

### Bankruptcy only through living costs

| Result | Laptop w pokoju u rodziców (hard, ×2) | Odłożone z magazynu (normal, ×1.4) | Bogaci starzy (easy, ×1) |
|--------|---|---|---|
| Careers ending in bankruptcy | 10.0% (median week 13) | 0.2% (median week 23) | 0.0% |
| Subscriptions at the end, median | 266 | 368 | 628 |
| Subscriptions at the end, best 10% | 757 | 1 094 | 2 210 |
| Money at the end, median | 1 342 zł | 2 184 zł | 4 190 zł |
| Careers ending with every item at the top level | 0.4% | 1.4% | 10.1% |
| Score before the multiplier, median | 12 510 | 15 752 | 22 052 |
| Score with the multiplier, median | 25 020 | 22 052 | 22 052 |
| Score with the multiplier, best 10% | 43 144 | 39 692 | 46 242 |
| Multiplier that would even out the medians | ×1.76 | ×1.40 | ×1.00 |

### With money penalties in risky choices: −100 zł on a failure, −300 zł on a critical failure

Every choice with a threshold of 16 or more carries the penalty: the most the writing
guide allows. Real content will have fewer.

| Result | Laptop w pokoju u rodziców (hard, ×2) | Odłożone z magazynu (normal, ×1.4) | Bogaci starzy (easy, ×1) |
|--------|---|---|---|
| Careers ending in bankruptcy | 56.3% (median week 8) | 17.8% (median week 13) | 3.0% (median week 17) |
| Subscriptions at the end, median | 66 | 308 | 600 |
| Subscriptions at the end, best 10% | 576 | 978 | 2 158 |
| Money at the end, median | −1 010 zł | 1 510 zł | 3 840 zł |
| Careers ending with every item at the top level | 0.2% | 1.1% | 8.9% |
| Score before the multiplier, median | 1 900 | 13 794 | 20 510 |
| Score with the multiplier, median | 3 800 | 19 311 | 20 510 |
| Score with the multiplier, best 10% | 37 100 | 35 946 | 44 826 |
| Multiplier that would even out the medians | ×10.79 | ×1.49 | ×1.00 |

Other players, 10 000 careers each. Careers ending in bankruptcy, living costs only /
with money penalties in risky choices:

| Player | Hard | Normal | Easy |
|--------|------|--------|------|
| `random` | 15.9% / 74.8% | 0.4% / 31.4% | 0.0% / 1.5% |
| `bestAverage`, keeping 1 000 zł | 10.3% / 56.4% | 0.0% / 2.0% | 0.0% / 1.3% |

### Against the targets

| Result (hard / normal / easy) | Target | Version 2 |
|-------------------------------|--------|-----------|
| Bankruptcy, living costs only | about 10% / 0% / 0% (`03-stats-and-dice.md`) | 10.0% / 0.2% / 0.0% |
| Multiplier that evens out the medians | below the ×2 / ×1.4 / ×1 the owner kept | ×1.76 / ×1.40 / ×1 |

### What it means

- **The living costs meet the target.** One hard career in ten goes bankrupt, around
  week 13; the normal and easy starts practically never do.
- **The multipliers fit.** With its ×2, the hard start's median is 25 020 against
  22 052 on the other two starts, a premium for its risk. The best 10% of careers end
  close together (43 144 / 39 692 / 46 242), so no start is the only sensible choice
  for the ranking.
- **Money penalties still hit the hard start hardest.** With a penalty in every risky
  choice, 56.3% of hard careers go bankrupt (normal 17.8%, easy 3.0%), against
  84.4% / 47.7% / 8.2% with a penalty in every choice. While a career has few
  subscriptions, the minimums of the typical effects make the hard choice the best bet
  (at 10 subscriptions a success gives +18 and a critical success +40), so the player
  takes it, fails three times in four and pays each time. See "Open decision" below.

## Results of version 1, before the decisions

Version 1 (living costs 200 zł), 20 000 careers per starting point, player
`bestAverage`, seed 1. Money penalties here are in every choice.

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

### With money penalties in every choice: −100 zł on a failure, −300 zł on a critical failure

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

### What it meant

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

## The owner's decisions

The owner chose on 2026-12-12 from the options below. They were checked with the
simulation of version 1 (10 000 careers per starting point, `bestAverage`; hard /
normal / easy; money penalties in every choice). "Version 1" is the run above.

| Option | Changes | Bankruptcy, living costs only | With money penalties | Score before the multiplier, median | Multiplier that evens out the medians |
|--------|---------|-------------------------------|----------------------|-------------------------------------|---------------------------------------|
| Version 1 | — | 75.0% / 23.4% / 0.4% | 97.6% / 83.0% / 27.4% | 1 420 / 12 568 / 20 242 | ×14.25 / ×1.61 / ×1 |
| A | Living costs 200 → 130 zł | 10.3% / 0.1% / 0.0% | 84.4% / 47.7% / 8.2% | 12 512 / 15 736 / 21 962 | ×1.76 / ×1.40 / ×1 |
| B | Living costs 200 → 150 zł, hard start 10 → 25 subscriptions | 9.5% / 1.3% / 0.0% | 83.4% / 58.8% / 10.5% | 12 678 / 15 122 / 21 420 | ×1.69 / ×1.42 / ×1 |
| C | Bankruptcy limit −1 000 → −2 000 zł, hard start 10 → 30 subscriptions | 9.7% / 4.0% / under 0.1% | 74.3% / 58.7% / 12.9% | 11 256 / 13 504 / 20 000 | ×1.78 / ×1.48 / ×1 |

1. **The economy of the first weeks: A.** One value brings the bankruptcies from
   living costs back to what `03-stats-and-dice.md` promised and leaves the starting
   points as they are; B and C change the hard start, and C doubles the debt the game
   allows. Applied as version 2 of the gameplay settings: the migration
   `20261212180000_settings_v2_living_costs` copies the newest version with living
   costs of 130 zł. The results above confirm the target.
2. **The difficulty multipliers: kept at ×2 / ×1.4 / ×1.** A multiplier that only
   evens out the medians would be ×1.76 / ×1.40 / ×1, so the hard start keeps the
   premium for its risk that the owner wanted. Without a change to the economy no
   multiplier would have helped: the hard start would have needed ×14.
3. **Money penalties in content: only in the failures of risky choices**, as the
   writing guide of [04-events.md](04-events.md) now says. A money penalty on every
   failure bankrupted 84.4% / 47.7% / 8.2% of careers even with A. The Architect took
   a risky choice to be one with a threshold of 16 or more, the hard and very hard
   presets; see the open decision below. CNT-3 runs the simulation again on the real
   content.

## Open decision: which choices are risky

The writing guide allows money penalties only in risky choices, and the documents do
not say which those are. Version 2, `bestAverage`, a penalty of −100 / −300 zł in
every choice that counts as risky:

| Choices with money penalties | Careers | Bankruptcy, hard / normal / easy |
|------------------------------|---------|----------------------------------|
| None | 20 000 | 10.0% / 0.2% / 0.0% |
| Threshold 19 (very hard) | 10 000 | 21.8% / 2.7% / 0.2% |
| Threshold 16 or more, and every situation also has a choice without a penalty | 10 000 | 32.5% / 5.7% / 1.3% |
| Threshold 16 or more (hard and very hard), the guide now | 20 000 | 56.3% / 17.8% / 3.0% |
| Every choice | 10 000 | 84.4% / 47.7% / 8.2% |

The rows for threshold 19 and for a choice without a penalty come from variants of
the typical content made for this comparison; the command has no option for them. The
last row is option A above.

- A hard choice (16) is the best bet while a career has few subscriptions. The
  minimums of its effects (+18 on a success, +40 on a critical success) outweigh its
  25% chance at +0. A money penalty there lands on the weakest careers, which take the
  choice, fail three times in four and pay each time. A safe choice in every situation
  helps only in part, because the hard choice is still the better bet.
- A very hard choice (19) is a gamble until the equipment gives +3 or +4, so a
  penalty there works as the "trap" of the writing guide. The careers that take it
  early are few, and the ones that take it later can pay.
- Recommended: **threshold 19**. The hard start then goes bankrupt in about one career
  in five even when every very hard choice carries a penalty, and the multipliers
  that even out the medians stay at ×1.81 / ×1.40 / ×1. Keeping 16 or more makes the
  hard start a lottery again in content that uses many penalties.
- Changing it touches the writing guide of `04-events.md`, `RISKY_THRESHOLD` of the
  simulation and the tables above; no setting changes.
