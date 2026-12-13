# 19 — The chat of the stream (CAR-6)

Status: **contract for the game** (what the chat is is decided in
[07-ui.md](07-ui.md) and [10-admin-panel.md](10-admin-panel.md), the texts in
[rules/rul-7-texts.md](rules/rul-7-texts.md); the rest below is the builder's call and is marked so).
No new route, no new error code, no migration. The line of the chat is the type `ChatLine`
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
   | `criticalSuccess`, `criticalFailure` | `any`, `critical` |
   | A choice without a roll | `any` |

   *The builder's call:* a critical result is `critical` and not also `success` or `failure`,
   because the four moments are four separate cases in the admin panel.

## The draw

Pool order is creation time, then id (as for situations), so a drawn number always means the same
message. For a step the draw is, in this order:

1. Count `n` = the number of candidates. `lines = min(CHAT_LINES_PER_STEP, n)`.
2. For each line in turn: the message `random.int(0, remaining - 1)` from the candidates that were
   not taken yet (a message appears once in a step), then its viewer name
   `generateNickname(phrases, exclude, limits, random)` with `exclude` = the nickname of the
   player and the names of the lines drawn before in this step. Its draws are those of RUL-7
   (3 or 4 per candidate).

The draws of the chat come **after every other draw of the call that makes the step**: after the
cast of a situation, and for an outcome after the d20 and the names of the statuses it granted.
So a call that had a draw sequence keeps it, and the new draws are appended.

A call that makes two steps draws the chat of each one at its place, in the order the steps are
made.

## What is stored

The lines are kept **with the step, as text**: `{ author, text }` per line in the stored step
(`careers.pending_step`), `author` the viewer name as drawn and `text` the message as a template.
Never the id of a message: messages are removed for good (ADM-3), and a step that is on screen
must read the same after that.

The field is new in the stored step and has a default (`[]`): a step stored before this task reads
as a step without a chat, and nothing has to be migrated. Nothing else is stored; the view is made
from this each time.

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

A drawn message that holds a placeholder other than the nickname of the player (a side character's
name, an unknown one) is a fault of the content, as it is for a situation: `ContentError`
naming `chat message <id>`, never the nickname, so **503 `service_unavailable`** with the fault in
the log, and **nothing is written** (the call that made the step is rolled back, the career stays
on the step it was on, the call can be repeated). The generator of viewer names failing (too few
phrases for the limits) is a `ContentError` too, with the same outcome. Only the messages that
were drawn are checked: the admin panel is where the pool is checked as a whole.

## Tests the task has to bring

- The rule, with a scripted random source: odklejka bounds, each moment per result tier, a
  smaller pool than three, an empty pool, no message twice in a step, names that differ from the
  nickname and from each other, the order of the draws.
- The calls through the whole application, on the database: the start of a career, a choice, a
  continue that opens the extra situation and the next week each give lines; the same lines
  after a second read (stored, not drawn again); a message removed after the step was made does
  not change the step; a step stored without the field reads as `chat: []`.
- Streamer mode: a listed word in a message and in a viewer name is masked on the request that asks
  for it and not on the one that does not, for the same step.
- A message with a placeholder it must not have: 503, and the career, its revision and its step
  are as before.
