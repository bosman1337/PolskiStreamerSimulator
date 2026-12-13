# 03 — Stats and dice

Status: **approved**

Every rule in this document was either stated by the owner or proposed during
design and then approved by the owner.

## Stats

| Stat | Meaning | Range | State |
|------|---------|-------|-------|
| Microphone level | Equipment; counts in talking situations: conversations, dramas, interviews, arguments | 1–5 | Decided |
| Camera level | Equipment; counts in appearance and going-out situations: IRL, galas, reactions | 1–5 | Decided |
| Computer level | Equipment; counts in gaming and technical situations: tournaments, failures, lag | 1–5 | Decided |
| Monitor level | Equipment; counts in chat-handling situations: donations, moderation, quick reactions | 1–5 | Decided |
| Money (zł) | Currency; below the bankruptcy limit the career ends | −100 000 000 to 100 000 000, far beyond play (RUL-2) | Decided |
| Subscriptions | Audience size | 0–10 000 000, the top far beyond play (RUL-2) | Decided |
| Odklejka | How unhinged the streamer is: 0 = calm and composed, 100 = controversial | 0–100 | Decided |

The four equipment levels are separate (decided). Each choice in a situation belongs
to one situation type, and the matching equipment level is what modifies its roll.
What the player buys first is therefore a build decision.

Decided: modifier = equipment level − 1, so level 1 gives +0 and level 5 gives +4.

Odklejka rules:

| Rule | State |
|------|-------|
| Odklejka never causes failure or the end of a career by itself. A player may want to be unhinged; that is a valid way to play (reference: alignment in Fable) | Decided |
| Odklejka influences which situations appear | Decided |
| Odklejka decides which statuses and sponsors are offered (see `05-career.md`) | Decided |
| Odklejka decides the tone of chat messages | Decided |
| Odklejka may also unlock or lock individual choices inside a situation; a locked choice is shown greyed out with the reason | Decided |
| Odklejka is not a dice modifier; only equipment levels modify rolls | Decided |

## Dice

Unlike the inspiration (PPS2), where a roll is pure luck against a percentage table,
stats modify the roll.

| Item | Value | State |
|------|-------|-------|
| Stats affect the roll result | Yes | Decided |
| Critical success and critical failure exist | Yes | Decided |
| Die | One d20. Two summed d20 were considered and rejected: results cluster in the middle and criticals become too rare | Decided |
| Modifier source | The equipment level matching the choice's situation type | Decided |
| Where the roll happens | On the server | Decided |

Check procedure (decided):

1. Roll one d20.
2. A natural 1 is a critical failure, whatever the modifier.
3. A natural 20 is a critical success, whatever the modifier.
4. Otherwise: roll + modifier ≥ threshold is a success, anything lower is a failure.

Result tiers: critical failure, failure, success, critical success. Each tier of each
choice has its own effects.

## Transparency (decided)

The player sees everything before choosing: the cost of a choice, the threshold, the
modifier that applies, and the potential reward and penalty of every result tier.
There are no hidden outcomes. The chance of success is also shown as a percentage
next to the threshold.

## Economy

| Flow | Rule | State |
|------|------|-------|
| Weekly income | Subscriptions × a fixed rate per subscription | Decided |
| Weekly cost | Fixed living costs | Decided |
| Subscription growth | After each week's stream, subscriptions grow. Effects can make that growth bigger or smaller for a number of weeks | Decided |
| One-off gains and losses | From situations: donations, fines, the cost of a choice | Decided |
| Equipment | Buying the next level of an item, one level at a time; the price rises with the level and is the same for all four items | Decided |
| Sponsors and statuses | May add weekly payments and other effects (see `05-career.md`) | Decided |
| Bankruptcy | Money below the bankruptcy limit ends the career | Decided |

Weekly growth formula (decided):

1. Base growth = subscriptions × base percentage, but not less than the minimum
   (defaults: 2%, at least +2).
2. Growth effects are percentages of that base growth, e.g. +50% or −50%. All
   active ones are added together.
3. Weekly growth = base growth × (100% + sum of effects), rounded to a whole number,
   never below 0.

Because effects scale the growth itself, they matter at every audience size: with
10 subscriptions the base growth is 2, a +50% effect makes it 3 and a −50% effect
makes it 1.

One-off change of subscriptions by a percentage (decided), such as +14% from an
outcome:

1. Change = subscriptions × percentage, rounded down to a whole number. 14% of 320
   subscriptions is 44.8, so the player gains 44 (320 → 364).
2. Rounding down holds for losses too: −5% of 330 subscriptions is −16.5, so the
   player loses 17.
3. If the effect has a minimum, the change is at least that big, in its own
   direction: +14%, at least +18 gives +18 at 100 subscriptions.
4. Subscriptions never drop below 0.

## Default settings (approved by the owner as starting values)

Default values the game ships with. They were checked with a simulation (below) but
not in play. All are
settings that the superadmin can change in the admin panel (decided), so they can be
tuned after playtests without touching code.

| Setting | Default |
|---------|---------|
| Career length | 52 weeks |
| Chance of an additional situation in a week | 25% |
| Weekly income per subscription | 2 zł |
| Weekly living costs | 130 zł (break-even at 65 subscriptions); 200 zł in version 1 |
| Weekly subscription growth | +2%, at least +2 subscriptions |
| Bankruptcy limit | −1000 zł |
| Starting odklejka | 50 on every starting point |
| Chance of a sponsor offer | 75%, checked every 4 weeks |
| Sponsor duration | 4 weeks |
| Weeks after which a refused or failed status offer returns | 8 weeks |

Equipment prices (the same for all four items):

| Upgrade | Price | Roll modifier after upgrade |
|---------|-------|-----------------------------|
| Level 1 → 2 | 500 zł | +1 |
| Level 2 → 3 | 1 500 zł | +2 |
| Level 3 → 4 | 4 000 zł | +3 |
| Level 4 → 5 | 10 000 zł | +4 |

Maxing all four items costs 64 000 zł, which few careers earn (see the simulation
check below), so the player has to choose what to invest in.

Starting points (the difficulty levels; decided):

| Starting point | Money | Equipment | Subscriptions | Score multiplier (decided) |
|----------------|-------|-----------|---------------|----------------------------|
| Laptop w pokoju u rodziców (hard) | 0 zł | all level 1 | 10 | ×2 |
| Odłożone z magazynu (normal) | 1 500 zł | all level 1 | 25 | ×1.4 |
| Bogaci starzy (easy) | 6 000 zł | all level 2 | 50 | ×1 |

Difficulty thresholds and the chance to reach them on a d20:

| Difficulty | Threshold | Chance at +0 | Chance at +4 |
|------------|-----------|--------------|--------------|
| Easy | 8 | 65% | 85% |
| Medium | 12 | 45% | 65% |
| Hard | 16 | 25% | 45% |
| Very hard | 19 | 10% | 30% |

These four are named presets in the situation editor; the author may also type any
threshold.

Typical subscription effects of one choice, as a guide for the author. The reward
grows with the difficulty; the penalty does not:

| Difficulty | Critical success | Success | Failure | Critical failure |
|------------|------------------|---------|---------|------------------|
| Easy (8) | +10%, at least +12 | +4%, at least +5 | −5% | −15% |
| Medium (12) | +20%, at least +25 | +8%, at least +10 | −5% | −15% |
| Hard (16) | +30%, at least +40 | +14%, at least +18 | −5% | −15% |
| Very hard (19) | +50%, at least +60 | +25%, at least +30 | −5% | −15% |
| Safe choice without a roll | — | −2% | — | — |

Average change of subscriptions per roll with these values, by roll modifier:

| Difficulty | +0 | +1 | +2 | +3 | +4 |
|------------|----|----|----|----|----|
| Easy (8) | +0.65% | +1.1% | +1.55% | +2.0% | +2.45% |
| Medium (12) | +0.95% | +1.6% | +2.25% | +2.9% | +3.55% |
| Hard (16) | +0.05% | +1.0% | +1.95% | +2.9% | +3.85% |
| Very hard (19) | −1.25% | +0.25% | +1.75% | +3.25% | +4.75% |

This is the intended shape: with weak equipment the medium choice is the best bet
and a very hard one is a gamble; with strong equipment the hardest choices pay the
most. Equipment is what makes risk worth taking. Every rolled choice beats the safe
choice on average, so playing safe is a way to avoid a bad critical, not a way to
win.

An earlier version of this guide scaled rewards and penalties together. Simulation
showed that hard choices then never paid off, so it was replaced.

## Simulation check

The defaults were run through the balance simulation of
[15-balance-simulation.md](15-balance-simulation.md): 20 000 careers per starting
point on the rules module, with version 2 of the settings. The simulated player takes
the choice with the best average change of subscriptions and buys the cheapest missing
equipment level whenever it can. Each situation offers two rolled choices of random
difficulty with the typical effects above. It is a model, not a playtest: real
situations will differ from the typical ones, and CNT-3 runs it again on the real
content.

| Result | Hard start | Normal start | Easy start |
|--------|-----------|--------------|------------|
| Careers ending in bankruptcy, living costs only | 10.0% (median week 13) | 0.2% | 0% |
| The same with money penalties in every risky choice, threshold 19 (failure −100 zł, critical failure −300 zł; `04-events.md`) | 21.9% | 2.8% | 0.2% |
| Subscriptions at the end, median | 266 | 368 | 628 |
| Subscriptions at the end, best 10% of careers | 757 | 1 094 | 2 210 |
| Careers that max all four equipment items | 0.4% | 1.4% | 10.1% |
| Score before the difficulty multiplier, median | 12 510 | 15 752 | 22 052 |

What follows from it:

- Bankruptcy from living costs alone is a danger only on the hard start and only
  in the first weeks. Money penalties in situations are what makes it a danger
  later and on other starting points; the author controls this through content.
  A penalty on every failure bankrupts most careers, so the writing guide keeps
  them to risky choices: a threshold of 19, the very hard preset. A penalty in
  the hard choices (16) as well would bankrupt more than half of the hard starts
  (`15-balance-simulation.md`).
- Maxing every item is rare, so the player has to choose what to invest in.
- A difficulty multiplier that only evens out the starting points would be about
  ×1.76 for the hard start and ×1.40 for the normal one. The owner first set ×3 /
  ×1.5 / ×1, then ×2 / ×1.4 / ×1 after a first rough check, and kept them after the
  simulation: the hard start has a premium for its bankruptcy risk without being the
  only sensible choice for the ranking.

The first check of these defaults was a rough model that promised about 10% / 0% /
0% bankruptcies with living costs of 200 zł. The simulation on the rules module found
75% / 23% / 0.4%, so version 2 lowered the living costs to 130 zł (decided by the
owner on 2026-12-12).
