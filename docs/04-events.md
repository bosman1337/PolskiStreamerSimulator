# 04 — Events (situations)

Status: **approved**

Every rule in this document was either stated by the owner or proposed during
design and then approved by the owner.

## Anatomy of a situation

| Part | Description | State |
|------|-------------|-------|
| Source | A real event from the Polish streaming scene | Decided |
| Text | Short, with placeholders instead of names: `Streamer {{nazwa}} czegoś chce` | Decided |
| Appearance conditions | Odklejka level influences which situations appear | Decided |
| Status conditions | A situation, or a single choice inside it, may require a status held by the player (see `05-career.md`) | Decided |
| Choices | 2–3 per situation | Decided |
| Choice: cost | Shown before choosing | Decided |
| Choice: check | Difficulty threshold and the equipment that counts | Decided (see `03-stats-and-dice.md`) |
| Choice: outcomes | Reward and penalty shown before choosing; may include the end of the career | Decided |
| Outcome tiers | Critical failure, failure, success, critical success, each with its own effects | Decided |
| Authoring | The owner writes all launch situations himself in the admin panel | Decided |

## Fields (decided)

Situation:

| Field | Meaning |
|-------|---------|
| Internal title | For the admin list only; never shown to players |
| Text | What the player reads; may contain placeholders |
| Enabled | A disabled situation is never drawn |
| Odklejka range | From–to; the situation is eligible only when the player's odklejka is inside. Default 0–100 |
| Week range | Optional from–to, for situations that only make sense early or late in a career |
| Required status | Optional |
| Priority | A priority situation is drawn before ordinary ones. Used for situations that offer a status |
| Source note | Optional private note for the author: which real event this is based on. Never shown to players |

Choice:

| Field | Meaning |
|-------|---------|
| Label | The text on the button |
| Situation type | Talking, appearance, gaming or chat handling; selects the equipment that modifies the roll |
| Threshold | The number to reach with d20 + modifier |
| Cost | Money paid when the choice is taken, whatever the result. Default 0 |
| Requirements | Optional odklejka range and required status. A choice the player does not qualify for is shown locked, with the reason |
| No roll | A choice may be marked as needing no roll; it then has a single outcome. Meant for safe options such as declining. Its outcome must contain at least one negative effect: there are no free choices (decided) |
| Outcomes | One per result tier (or one, if no roll): a line of text and a list of effects |

## Drawing a situation (decided)

1. Take all situations that are enabled, not yet used in this career, and whose
   odklejka range, week range and required status match the player's state.
2. If any of them is a priority situation, draw one of those at random.
3. Otherwise draw one of the rest at random; every eligible situation has the same
   chance.
4. If no unused situation is eligible, repeat steps 1–3 without the "not yet used"
   condition and take the eligible situation used longest ago (see
   `02-core-loop.md`). Priority situations come first here too, and a situation
   that offers a status is not taken this way (decided 2026-12-12).

A situation that offers a status and was refused or failed becomes eligible again
8 weeks after it was last drawn, as long as the player still does not hold that
status. Otherwise the content behind the status would be locked for the whole
career. This is the only way such a situation comes back, and it is not drawn at
all while the player holds every status it offers (decided 2026-12-12). The exact
rules are in `rules/rul-4-situation-draw.md`.

## Effects catalog

Every decision can have consequences (decided). An outcome of a choice, a sponsor
offer or a status is built from the same catalog of effects.

| Effect | Example | State |
|--------|---------|-------|
| Equipment level up or down | +1 microphone level, −1 computer level | Decided |
| Subscription growth after streams, better or worse | +50% weekly growth for 4 weeks; −50% weekly growth for 4 weeks (formula in `03-stats-and-dice.md`) | Decided |
| Money, one-off | +500 zł donation, −300 zł fine | Decided |
| Subscriptions, one-off | +8% subscriptions (with an optional minimum), −5% subscriptions, or a fixed number | Decided |
| Odklejka change | +7, −5 | Decided |
| Weekly payment for a number of weeks | +300 zł a week for 4 weeks | Decided |
| Grant a status | Partner network membership | Decided |
| End of career | Permanent ban | Decided |

Rules (decided):

- An effect is either immediate or temporary. A temporary effect has a duration in
  weeks and is listed on screen with the weeks remaining.
- Equipment levels stay within 1–5, odklejka within 0–100, subscriptions within
  0–10 000 000 and money within −100 000 000 to 100 000 000 zł. The last two lie far
  beyond play and only keep every number storable (decided 2026-12-13, RUL-2). An
  effect that would cross a limit is cut at the limit.
- All effects of all result tiers are shown before the player chooses.

## Placeholders

| Placeholder | Filled with | State |
|-------------|-------------|-------|
| `{{nazwa}}` | A parody nickname generated from the phrase list, drawn fresh every time | Decided |
| `{{nazwa2}}`, `{{nazwa3}}` | Further, different nicknames in the same situation | Decided |
| `{{gracz}}` | The player's nickname | Decided |
| `{{gracz:forma męska\|forma żeńska}}` | One of the two forms, by the player's gender, e.g. `{{gracz:gotowy\|gotowa}}` | Decided |

The same nickname is used for a placeholder across the situation text, its choices
and its outcomes.

The admin panel has a reference page listing these placeholders, and its editors
let the author insert them from a palette instead of typing them (decided, see
`10-admin-panel.md`).

Polish grammar (decided):

- Templates always put a declined common noun before the nickname
  (`streamerowi {{nazwa}}`, `ze streamerką {{nazwa}}`), so the nickname stays in the
  nominative.
- Generated nicknames are gender-neutral. The gender of a side character is fixed by
  the author's wording (`streamer` or `streamerka`).
- Situations are written in the present tense (`Dzwonisz`), which keeps gendered
  forms for the player rare.

## Nickname generator (decided)

The phrase list holds two kinds of entries: beginnings and endings. A nickname is
one beginning plus one ending, sometimes followed by a number: one nickname in four
ends with a number from 1 to 99, a fixed rule rather than a setting (decided
2026-12-12). The same generator
serves the player's nickname field, side characters and viewer names in chat. The
player's own nickname is never produced for a side character.

## Writing guide for the author

- One situation is one moment: 1–3 sentences of text.
- The player is always the streamer the event happened to. Never name the real
  person; side characters get `{{nazwa}}`.
- Platforms, networks, sponsors and organisations appear under parody names.
- At least one choice has no up-front cost and no requirements, so it is always
  available.
- No choice is free: even the safest one costs the player something small, e.g. a
  few percent of subscriptions.
- A tempting choice with a harsh critical failure is the "trap" pattern. The harsh
  outcome is always visible before choosing.
- Use the typical thresholds and effect sizes from `03-stats-and-dice.md` as a
  baseline: harder choices pay more, safer ones less.
- Only a risky choice loses money when it fails: a threshold of 19 or more, the
  very hard preset. The typical penalty is −100 zł on a failure and −300 zł on a
  critical failure. Other choices, the hard ones (16) among them, lose
  subscriptions when they go wrong, not money: while a career has few
  subscriptions the hard choice is its best bet, and a money penalty there
  bankrupts the weakest careers (`15-balance-simulation.md`; decided by the owner
  on 2026-12-12).
- Spread situations across the odklejka scale so that calm and unhinged careers
  both have content. Suggested launch split: about 40 situations for any odklejka,
  about 30 for the calm half, about 30 for the unhinged half.
- There are no excluded topics (decided); the rules on names in
  `06-real-people-and-satire.md` still apply to every situation.
