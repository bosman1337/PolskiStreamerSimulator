# 19 — The chat of the stream (CAR-6)

Status: **contract for the game** (what the chat is is decided in
[07-ui.md](07-ui.md) and [10-admin-panel.md](10-admin-panel.md), the texts in
[rules/rul-7-texts.md](rules/rul-7-texts.md); the rest below is the builder's call and is marked so).
No new route, no new error code, no migration. A fault of the chat content ends the chat of the
step and is logged; it is never a 503. The line of the chat is the type `ChatLine`
(`packages/shared/src/game-api.ts`), which both the situation and the outcome step already
carry as `chat` and which is `[]` until this task. One constant is new,
`CHAT_LINES_PER_STEP` in `packages/shared/src/rules.ts`.

## What exists

| Part | State |
|------|-------|
| The pool of messages (`chat_messages`: text, odklejka range, moment) and its admin API | Done (ADM-3) |
| `ChatLine { author, text }` and `chat` on the situation and outcome steps | Done, always `[]` |
| `fillText`, `maskNickname`, `generateNickname`, `castNamesUsed` (RUL-7) | Done |
| Streamer-friendly mode on the request (`x-streamer-mode: 1`), masking of every text of the view | Done (CAR-1 to CAR-5); the chat joins it |
| Choosing lines, keeping them with the step, putting them in the view | **This task** |

## Which steps show the chat

The situation and the outcome. No other step has a chat (`ChatLine[]` is only on those two).
A step shows **at most `CHAT_LINES_PER_STEP` = 3** lines: the mockups show three or four, one of
them only in a theme. It is a constant and not a setting (*the builder's call*); fewer lines than
that is right when fewer messages fit, and none is right too: the chat is decoration, so a pool
with no fitting message gives `chat: []` and never an error.

## Which messages fit

A message is a candidate for a step when both hold:

1. **Odklejka.** Its range contains the odklejka of the player at that step (both ends included):
   for a situation the odklejka of the career when the step is made; for an outcome the odklejka
   after the cost and the effects of the choice (`after.odklejka`: the chat reacts to what the
   player is now).
2. **Moment.** A situation takes the messages of the moment `any`. An outcome takes `any` and one
   more moment by the result tier:

   | Result | Moments |
   |--------|---------|
   | `success` | `any`, `success` |
   | `failure` | `any`, `failure` |
   | `criticalSuccess` | `any`, `success`, `critical` |
   | `criticalFailure` | `any`, `failure`, `critical` |
   | A choice without a roll | `any` |

   A critical success is a success and a critical failure is a failure (the Architect's call, as
   [10-admin-panel.md](10-admin-panel.md) reads: "after a success", "after a critical result (a
   critical success or a critical failure)"), so a message written for `success` also follows a
   critical success. The panel says so where it asks for the moment.

## The draw

Pool order is creation time, then id (as for situations), so a drawn number always means the same
message. For a step the draw is, in this order:

1. Count `n` = the number of candidates. `lines = min(CHAT_LINES_PER_STEP, n)`.
2. For each line in turn: the message `random.int(0, remaining - 1)` from the candidates that were
   not taken yet (a message appears once in a step); the message is checked (see "Faults of the
   content"); then its viewer name `generateNickname(phrases, exclude, limits, random)`. Its draws
   are those of RUL-7 (3 or 4 per candidate). `exclude` is every name that is already on the
   step, so that no viewer looks like another person of it: the nickname of the player, the
   names of the cast of the step (for an outcome the cast of its situation and the names of the
   statuses it granted) and the viewer names of the lines drawn before. RUL-7 lists only the
   player's nickname for the chat (the Architect's call to add the others).

The draws of the chat come **after every other draw of the call that makes the step**: after the
cast of a situation, and for an outcome after the d20 and the names of the statuses it granted.
So a call that had a draw sequence keeps it, and the new draws are appended.

A call makes at most one step that shows a chat (a situation, or an outcome), so this is the
whole order of its draws.

## What is stored

The lines are kept **with the step, as text**: `{ author, text }` per line in the stored step
(`careers.pending_step`), `author` the viewer name as drawn and `text` the message as a template.
Never the id of a message: messages are removed for good (ADM-3), and a step that is on screen
must read the same after that.

The field is new in the stored step and has a default (`[]`): a step stored before this task reads
as a step without a chat, and nothing has to be migrated. The outcome the career log keeps (`career_log.outcome`, as the player saw it) has the chat of that
outcome too, which the moderation of the ranking can read. Nothing else is stored; the view is
made from this each time.

## What the player gets

`CareerView.step.chat`, always present, in the order drawn:

- `text` is the stored template filled with the nickname and gender of the player and no side
  character (`fillText` with an empty cast, RUL-7 "What the API masks"), so `{{gracz}}` and its
  forms work and nothing else does.
- `author` is the viewer name. In streamer-friendly mode the text is masked like every text, and
  `author` through `maskNickname` like every nickname (a listed word inside it is masked).
- Streamer-friendly mode is a property of the request; the stored lines are never masked, so the
  same step reads unmasked a moment later without it.

## Faults of the content

The chat is decoration with no effect on play ([10-admin-panel.md](10-admin-panel.md)), so a fault
of its content never stops the step: **the first fault ends the chat of that step**. The lines
drawn before it stay, no more chat draw is made (so the order of the draws is still fixed), the
step is stored as usual and the call answers as usual (201 for the start of a career, 200 for the other calls) with fewer
lines, or none. The API logs a `warn`
naming the content, never the nickname of the player or a nickname at all:

- `chat message <id>`: the drawn message holds a placeholder other than the nickname of the
  player (a side character's name, one that does not exist). The admin API does not accept such a
  message (16-admin-content.md), so it can only come from a seed or a change made by hand in the
  database. The check comes before the viewer name is drawn, so a bad message ends the chat
  before it takes a draw for its name.
- `chat viewer names`: the generator finds no name in 20 candidates (the phrases are too long for
  the limits, or too few). The line that needed the name is not shown.

Only the messages that were drawn are checked: the admin panel is where the pool is checked as a
whole. This differs from the other texts of a step, whose fault is a 503 with nothing stored
(CAR-2): those texts are the step, the chat is not.

## Tests the task has to bring

- The rule, with a scripted random source: odklejka bounds, each moment per result tier (a critical
  result takes the moment of its kind too), a smaller pool than three, an empty pool, no message
  twice in a step, names that differ from the nickname, the cast and each other, the order of the
  draws, and where a fault ends the chat.
- The calls through the whole application, on the database: the start of a career, a choice, a
  continue that opens the extra situation and the next week each give lines; the same lines
  after a second read (stored, not drawn again); a message removed after the step was made does
  not change the step; a step stored without the field reads as `chat: []`.
- Streamer mode: a listed word in a message and in a viewer name is masked on the request that asks
  for it and not on the one that does not, for the same step.
- A message with a placeholder it must not have, and a generator that finds no name: the usual
  answer (201 for the start of a career, 200 for the other calls), the lines
  drawn before stay, no more chat draw is made, a `warn` in the log that names the content and
  not the nickname, and the step is stored.
