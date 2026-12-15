# 21 — Admin situations API (SIT-1)

Status: **contract for the panel**. What a situation holds is decided in
[04-events.md](04-events.md) ("Fields") and what the editor checks in
[10-admin-panel.md](10-admin-panel.md) ("Situation editor"); this page decides how the API takes
and gives a situation. The types are in `packages/shared/src/admin-situations.ts`. The rest of
the content is [16-admin-content.md](16-admin-content.md) (ADM-3), and what is said there about
texts and effects holds here too.

A situation is saved as one: its fields, its two or three choices and the outcomes of each choice
go in one body and are stored in one transaction. The tables are those of the data model
(`situations`, `choices`, `outcomes`), so SIT-1 needed no migration; the one column added since
is the author of the last change ("Who changed it last", below).

Every call sits behind the guard of [14-admin-auth.md](14-admin-auth.md): 401 `unauthorized`
without a session, 403 `password_change_required` while the first password is in place, 403
`forbidden` for a foreign `Origin` on a call that changes something. Both roles may call
everything here (`10-admin-panel.md`: "Situations: add, edit, disable", Admin).

## Calls

`{path}` is `/api/admin/situations` (`ADMIN_SITUATIONS_PATH`).

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET {path}` | 200 | `AdminContentList<AdminSituationSummary>`: `{ items }` |
| `GET {path}/{id}` | 200 | `AdminSituation` |
| `POST {path}` | 201 | the new `AdminSituation` |
| `PUT {path}/{id}` | 200 | the `AdminSituation` as stored |
| `PUT {path}/{id}/enabled` | 200 | the `AdminSituation`, `enabled` as sent |
| `DELETE {path}/{id}` | 204 | none |
| `POST {path}/{id}/restore` | 200 | the `AdminSituation`, `hidden` false |

- Bodies are JSON with exactly the fields of `AdminSituationInput` (`POST`, `PUT`) or
  `AdminSituationEnabledRequest` (`PUT …/enabled`). A field that is missing, of another type or
  unknown is a 400 `validation_failed`, as everywhere.
- A body on these paths may have up to 64 kB (`ADMIN_SITUATION_LIMITS.maxBodyBytes`); the rest
  of the API keeps 16 kB. A situation at every limit of this page, written in four-byte
  characters, is about 30 kB, so a valid situation is never refused for its size. A bigger body
  is a 413 `payload_too_large`.
- `PUT {path}/{id}` replaces the whole situation, its choices and outcomes included; there is no
  partial update. Two admins saving the same situation: the last write wins, as in ADM-3, and
  `updatedAt` is there for a later precondition.
- `PUT …/enabled` changes `enabled` and nothing else, so the list can switch a situation on or
  off without sending it whole. Sending the value it has already is a 200 as well.
- `DELETE` **hides** the situation (`hidden` true): it stays in the database and in the list,
  and every call still works on it. A second `DELETE` is 204 again. `POST …/restore` shows it
  again; on a situation that is not hidden it is 200 with the situation as it is.
- An id that does not exist, or is not an id, is a 404 `not_found` on every call.
- The list is not paged and includes the hidden situations. It is sorted by `title` in the
  Polish alphabet, then by id.
- Every answer has `Cache-Control: no-store`.

## The editor's settings

The editor fills a threshold from a preset (`10-admin-panel.md`, "Situation editor"). The presets
are kept with the other settings, which only the superadmin may read
([17-admin-settings.md](17-admin-settings.md)), so the editor reads them here.

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET /api/admin/situation-editor` (`ADMIN_SITUATION_EDITOR_PATH`) | 200 | `SituationEditorConfig` |

- Both roles may call it, behind the guard above. It has no errors of its own.
- `thresholdPresets` are the presets of the other settings as stored, in the superadmin's order;
  an empty list when there are none. Nothing is masked: the panel shows the content as written.
- The answer has `Cache-Control: no-store`, so a change of the presets shows on the next load of
  the editor.
- The game's `GET /api/config` does not carry the presets. The game never uses them, and the
  public API gives only what the game's screens need.
- The numbers the API computes for the editor are under the same path (below).

Decided in the review of #55 on 2026-12-15.

### Chances and averages (#53)

Next to a threshold the editor shows the chance at each equipment level, and for every rolled
choice the average effect on subscriptions and money (`10-admin-panel.md`, "Situation editor").
The API counts them with the rules of the game, so the panel holds no copy of the dice. Neither
call stores anything.

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET /api/admin/situation-editor/chances` (`ADMIN_SITUATION_CHANCES_PATH`) | 200 | `SituationEditorChances` |
| `POST /api/admin/situation-editor/averages` (`ADMIN_SITUATION_AVERAGES_PATH`) | 200 | `ChoiceAverages` |

- Both roles may call them, behind the guard above. The `POST` checks `Origin` like every
  `POST`. Every answer has `Cache-Control: no-store`.
- Both count with the current gameplay version and give its number as `settingsVersion`.
  - They give one entry per equipment level, from 1 to `equipment.maxLevel` of that version.
  - The modifier of a level is `equipment.rollModifiers[level − 1]`, the same for every item, so
    the situation type changes no number.
- `chances` gives, for each level, the success chance in whole percent at every threshold from 1
  to 30 (`ADMIN_SETTINGS_LIMITS.maxThreshold`).
  - `chancePercent[t − 1]` is the chance at threshold `t`, counted by `successChancePercent` of
    the rules.
  - The editor looks up the chance of a typed threshold or of a preset in this table, so typing
    makes no call.
- `averages` takes a rolled choice as drafted, saved or not (`ChoiceAveragesRequest`):
  - `cost` and `threshold`, with the rules of a choice ("Choices");
  - `outcomes`: the four result tiers, each `{ effects }` only, with the shape and bounds of an
    outcome's effects ("Outcomes"). Nothing is read from the database, so a `grantStatus` of a
    status that does not exist is no error here. The rules across a choice or a situation are not
    checked either, because the numbers are for a draft;
  - `subscriptions`: the player's subscriptions the averages are counted for, a whole number from
    0 to `SUBSCRIPTIONS_MAX`. Percentages and the floor at 0 depend on it.

  A body that breaks a rule is a 400 `validation_failed`. The paths are those of a situation body
  without the `choices.N.` prefix, such as `outcomes.failure.effects.0.amount` or `threshold`.
- How `averages` counts, for each level:
  - `resultTier` of the rules sorts the 20 faces of the d20 into the four tiers;
  - each average is the sum over the 20 faces divided by 20, so it is a multiple of 0.05;
  - `subscriptions` is the change made by the outcome's `subscriptions` and `subscriptionsPercent`
    effects, applied in order from `subscriptions`, as `subscriptionChange` of the balance
    simulation counts it (`15-balance-simulation.md`);
  - `money` is the outcome's `money` effects, plus each `weeklyPayment` times its `weeks`, minus
    the `cost`, which is paid whatever the result.
- Some effects are left out of the averages. The editor still shows them in the list as they are:
  - `growth`, because its size depends on the career;
  - odklejka, equipment, statuses and the end of a career;
  - the bounds of money, because no money is given.
- A choice without a roll has no averages: its one outcome is what happens.
- Builder's note: reuse the rules and the simulation's `subscriptionChange` as they are. Nothing in
  `src/rules` or `src/simulation` changes.
- For the panel:
  - the editor shows levels 1, 3 and 5 (`10-admin-panel.md`), those the version has;
  - it asks for the averages again after a short pause in typing, when the cost, the threshold, an
    effect or the subscriptions change;
  - the subscriptions field is the panel's, with a starting value of its choice, such as 100. The
    starting points have 10 to 50, and the example career of `05-career.md` ends with 600.

Decided in the review of #53 on 2026-12-15.

## Enabled and hidden

Both keep a situation from being drawn (`ContentService.drawableSituations` takes those that are
enabled and not hidden). They mean different things to the author:

| State | Meaning | Changed by |
|-------|---------|------------|
| `enabled` false | A draft, or a situation held back for now. It stays in the author's list | `PUT {path}/{id}`, `PUT …/enabled` |
| `hidden` true | Removed, for the author. Kept because the career log refers to it and the draw of RUL-4 reads that log (`career_log.situation_id` cannot point at nothing) | `DELETE`, `POST …/restore` |

The two are independent: a restored situation keeps the `enabled` it had. A career whose pending
step shows the situation keeps its own copy of the text and the choices (`careers.pending_step`,
CAR-2), so neither state and no edit changes a step a player is on; the next draw sees the change.

Nothing stops the author from disabling or hiding the last situation. Whether a situation can be
drawn depends on the player's odklejka, week and statuses, so one enabled situation would not
promise a step anyway: gaps are what the coverage view shows (SIT-3), and the launch waits for
the content (CNT-1).

## The situation

`AdminSituation` is the `Situation` of `content.ts`, the shape the game reads, with `hidden`,
`createdAt`, `updatedAt` and `updatedByLogin` ("Who changed it last"). The body,
`AdminSituationInput`, is the same without `id`, `hidden`, the times and the author, with choices
that may carry an `id` (below).

| Field | Rule |
|-------|------|
| `title` | The internal title, for the admin list. 1 to 100 characters, no placeholder. Two situations may have the same title |
| `text` | What the player reads. 1 to 500 characters, every placeholder |
| `enabled` | true or false |
| `odklejka` | `{ from, to }`, whole numbers, 0 ≤ from ≤ to ≤ 100 |
| `weeks` | null (any week) or `{ from, to }`, whole numbers, 1 ≤ from ≤ to ≤ 520. 520 is `ADMIN_SETTINGS_LIMITS.maxWeeks`, the longest career the settings take, so a `to` of 520 means "until the end" |
| `requiredStatusId` | null or the id of a status (see "Statuses") |
| `priority` | true or false |
| `sourceNote` | null or 0 to 500 characters, no placeholder. An empty note is stored and answered as null |
| `choices` | 2 or 3 choices (`04-events.md`), in the order of the buttons |

## Choices

Each choice is one of the two kinds of `Choice` in `content.ts`:

| Field | Kind | Rule |
|-------|------|------|
| `id` | both | Absent for a new choice. On `PUT`, the id of a choice the situation has (below) |
| `kind` | both | `rolled` or `noRoll` |
| `label` | both | The text on the button. 1 to 100 characters, every placeholder |
| `cost` | both | A whole number from 0 to 1 000 000 (`maxCost`) |
| `requirements` | both | `{ odklejka, statusId }`. `odklejka` is null or `{ from, to }` with 0 ≤ from ≤ to ≤ 100; a range of 0–100 asks nothing, so it is stored and answered as null. `statusId` is null or the id of a status |
| `situationType` | `rolled` | `talking`, `appearance`, `gaming` or `chatHandling` |
| `threshold` | `rolled` | A whole number from 1 to 30 (`ADMIN_SETTINGS_LIMITS.maxThreshold`, the bound of the threshold presets, so every preset fits) |
| `outcomes` | `rolled` | `{ criticalFailure, failure, success, criticalSuccess }`, all four, each an outcome |
| `outcome` | `noRoll` | One outcome |

A field of the other kind, a `threshold` on a choice without a roll for one, is unknown and so a
400.

**Which choice is which.** A `PUT` keeps a choice that comes with its `id`: the row is updated,
whatever changed in it, its kind included, and the steps of the career log that took it keep
their reference. A choice without `id` is added. A choice the situation had and the body leaves
out is removed; the steps of the log that took it keep their own record of the step and lose the
reference (`career_log.choice_id` becomes null, as the data model foresees). An `id` that is not
one of the situation's choices, and on `POST` every `id`, is a 400 on `choices.N.id`, and so is
an `id` that an earlier choice of the body has already. Ids are compared in lower case.

The order of `choices` is the order of the buttons; the API stores it as positions 1, 2 and 3.

## Outcomes

An outcome is `{ text, effects }`:

| Field | Rule |
|-------|------|
| `text` | 1 to 300 characters, every placeholder |
| `effects` | 0 to 10 effects (`maxOutcomeEffects`) of any kind of the catalog, with the rules of `16-admin-content.md` ("Effects"). `growth` and `weeklyPayment` carry `weeks` as well: a whole number from 1 to 520, the number of weekly settlements the effect takes part in (`Duration` in `effects.ts`) |

### A negative effect

A choice without a roll needs at least one negative effect in its outcome (`04-events.md`: "there
are no free choices"). An effect is negative when it is a loss for the player:

| Effect | Negative when |
|--------|---------------|
| `money`, `subscriptions`, `weeklyPayment` | `amount` is below 0 |
| `subscriptionsPercent`, `growth` | `percent` is below 0 |
| `equipment` | `levels` is below 0 |
| `endCareer` | always |
| `odklejka` | never: odklejka is neither a gain nor a loss (`03-stats-and-dice.md`) |
| `grantStatus` | never |

The cost of the choice does not count, as the rule is on the outcome. This reading is decided for
SIT-1 from the words of `04-events.md` and `10-admin-panel.md`; should the owner want a paid
choice without a roll to pass on its cost alone, the check reads `cost` as well.

## Rules across the situation

Checked on `POST` and `PUT`, each a 400 `validation_failed` with the path given:

| Rule | Path |
|------|------|
| 2 or 3 choices | `choices` |
| At least one choice has `cost` 0 and no requirement (`odklejka` and `statusId` null). The player can then always act: a choice that costs nothing is open at any money (`15-balance-simulation.md`), and a requirement may lock a choice | `choices` |
| Every rolled choice has all four outcomes | `choices.N.outcomes.<tier>` |
| Every choice without a roll has a negative effect | `choices.N.outcome.effects` |
| The choice ids (above) | `choices.N.id` |
| The statuses (below) | the field that names the status |

### Statuses

A situation names statuses in three places: `requiredStatusId`, the `requirements.statusId` of a
choice, and the `statusId` of a `grantStatus` effect. The rule of `16-admin-content.md`
("Effects") applies to the three together: every status id of the body that the stored situation
does not name yet, in any of the three places, must be of a status that exists and is not hidden,
else a 400 on that field (`requiredStatusId`, `choices.N.requirements.statusId`,
`choices.N.outcomes.<tier>.effects.M.statusId` or `choices.N.outcome.effects.M.statusId`). An id
the stored situation names already passes whatever happened to its status since, so saving a
situation unchanged, or moving a requirement from the situation to a choice, creates no new
reference. On `POST` nothing is stored yet, so every id must be of a status that is not hidden.
Ids are kept in lower case, as in ADM-3.

The editor shows which named status is hidden: the panel has every status, hidden ones too, from
`GET /api/admin/statuses`.

## Texts

As in `16-admin-content.md` ("What is checked on every text"): a text is trimmed and turned into
NFC when it arrives, lengths count code points, a text is one line with no control character and
no invisible format character, and placeholders are checked with the rule the game fills them
with, so a stored text can always be filled. An unknown placeholder, a `{{` that is not closed
and a `{{…}}` in a field that takes none are a 400 with the path of the field. The message never
repeats the text.

| Field | Placeholders allowed |
|-------|----------------------|
| `text`, `choices.N.label`, the `text` of every outcome | `{{nazwa}}`, `{{nazwa2}}`, `{{nazwa3}}`, `{{gracz}}`, `{{gracz:a\|b}}` (`10-admin-panel.md`, "Where placeholders work") |
| `title`, `sourceNote` | none: neither is filled nor shown to a player |

## Saving

- `POST`, `PUT`, `PUT …/enabled`, `DELETE` and `POST …/restore` each run in one transaction that
  starts with the lock of the situation writes, `pg_advisory_xact_lock(7305)`, so two saves of
  one situation never mix their choices. The status checks read inside that transaction and are
  not serialized with hiding a status (lock 7302), as in ADM-3: the worst case is a reference to a
  status hidden at the same moment, which content may hold anyway.
- The checks that need the database (the situation exists, the choice ids, the statuses) come
  after the others, so a body can get a second 400 once the first is fixed. A `PUT` with a valid
  body on an id that does not exist is a 404.
- What the API stores, the game reads. Every answer that holds a whole situation is built with
  `situationOf` of `ContentService`, the function the draw uses, so a situation the game could not
  read would fail here first. The checks of this page are stricter than the game's reading
  (`effects-schema.ts`), so a saved situation never makes the draw answer 503.

## Who changed it last

`updatedByLogin` is the login of the admin who made the last change to the situation, kept in
`situations.updated_by_login` with the rules of [20-career-journal.md](20-career-journal.md)
(§1): copied from the session that made the call (`CurrentAdmin`), still readable after that
admin is removed, and never taken from the body (a body that carries it is a 400, as any unknown
field). The owner approved the column on 2026-12-13.

- It changes together with `updatedAt`, on every call that writes the situation: `POST`,
  `PUT {path}/{id}` (the choices and outcomes are part of the situation, so a change of one of
  them is a change of the situation), `PUT …/enabled` (it writes the row even with the value it
  had), a `DELETE` that hides and a `POST …/restore` that shows. A second `DELETE`, and a restore
  of a situation that is not hidden, write nothing and keep both, as for statuses and sponsors.
- It is `null` for a situation last written before the column: the author of an earlier change
  is not known, and nothing is filled in.
- The list has it as well (`AdminSituationSummary`), so the list page and the editor can show it
  (SIT-3, SIT-4).

## Duplicate, filters and coverage

`10-admin-panel.md` asks for these; none needs a call of its own:

- **Duplicate.** The panel reads the situation (`GET {path}/{id}`), opens a new one in the editor
  with its fields and choices, without the choice ids, and the author saves it with `POST`. The
  copy is a starting point the author changes, so it is stored only once it is saved and valid,
  and it is new content, so the status rule applies to it as to any new situation. A copy made by
  the API would store an unfinished situation, or one that names a hidden status.
- **Filters.** By enabled state, hidden state, odklejka range and required status: the list
  holds every situation with these fields (`AdminSituationSummary`) and the panel filters, as in
  ADM-3. The list stays small (CNT-1 plans at least 100 situations), so it is not paged.
- **Coverage.** How many situations can be drawn at each point of the odklejka scale (SIT-2,
  SIT-3) is counted by the panel from the same list: the enabled situations that are not hidden,
  by their `odklejka`.
- **Dashboard.** The "Pulpit" of the panel (SIT-7, `10-admin-panel.md`) shows the counts of each
  content type and how many situations, chat messages and sponsors cover each part of the
  odklejka scale. The panel counts all of it from the lists it reads anyway: the situations here,
  and the statuses, sponsors, chat messages, nickname phrases and masked words of
  `16-admin-content.md`.
  - Each list is whole and holds the hidden items, so the panel counts both the totals and the
    hidden ones.
  - The parts of the scale are the tens of the situations page, 0–9 up to 90–100.
  - A part's count is the fewest items that can be drawn at any odklejka point of it, by the rule
    of the situations page.
    - Situations count when they are enabled, not hidden and without a required status. Their
      weeks are left aside: a situation counts as if it could come in any week. The dashboard is
      about the odklejka scale, and the situations page shows the weeks. Taking the worst week
      instead would let rarely written weeks, such as those after week 52, make every part look
      empty.
    - Sponsors count when they are not hidden.
    - Chat messages all count, whatever their moment.
  - There is no `/api/admin/dashboard`. The coverage rule stays in one place, the panel's
    `coverage.ts`, so a count made by the API cannot drift from the situations page.

  Decided in the review of #54 on 2026-12-15.

## Errors of these calls

| Case | Status | `error` |
|------|--------|---------|
| No session, or it has expired | 401 | `unauthorized` |
| The first password is still in place | 403 | `password_change_required` |
| A foreign `Origin` on a call that changes something | 403 | `forbidden` |
| The situation does not exist | 404 | `not_found` |
| A body that is not valid, or a rule of this page broken | 400 | `validation_failed`, with `details` |
| A body over 64 kB | 413 | `payload_too_large` |

There is no 409: nothing here has to be unique.

## Not in this task

- A precondition against two admins editing one situation at once (the last write wins, as in
  ADM-3).
- Bulk import (outside the first version, `11-backlog.md`).
- The editor numbers (SIT-2), the list page and the coverage view (SIT-3), the editor page
  (SIT-4), the placeholder palette (SIT-5), the preview (SIT-6) and the dashboard (SIT-7).

## Notes for the builder

Not part of the contract.

- Place: next to ADM-3 in `admin-content/`, to reuse `content-http.ts` (`noStore`, `notFound`,
  `sortedByText`), `content-text.ts` and `effects.schemas.ts`, or a module of its own that
  imports them.
- `effects.schemas.ts` gets an outcome effect schema: the effects of `sponsorEffectSchema`, with
  `weeks` (1 to `ADMIN_SETTINGS_LIMITS.maxWeeks`) on `growth` and `weeklyPayment`,
  `satisfies z.ZodType<OutcomeEffect>`; and the negative-effect test of this page.
- Positions: `choices` has a unique index on `(situation_id, position)`, and a position is at
  least 1. Updating the kept choices in place can collide on the way, when two choices swap
  places: move the kept ones to free positions first (101, 102, 103), add the new ones, then set
  the final positions. Nothing refers to an outcome row, so the outcomes of a kept choice can be
  deleted and inserted again.
- `configure-app.ts`: two JSON parsers whose `type` functions never both match, one with
  `ADMIN_SITUATION_LIMITS.maxBodyBytes` for a JSON request under `/api/admin/situations` and one
  with 16 kB for every other JSON request. Each body must be read by exactly one parser: a parser
  does not skip a body that another one has read, and body-parser 2 then fails with a 500 (found
  while building SIT-1, PR #129). The parser runs before the guard, so a caller without a session
  can send 64 kB there before its 401; reading that much is cheap.
- The author: one migration adds `updated_by_login TEXT NULL` to `situations` and nothing else
  (no default, nothing filled in). The controller passes `admin.login` to each call that writes,
  as in ADM-3, and `view` and `summaryOf` answer it. The DB tests that compare an answer with a
  body or with the game's reading (`bodyOf`, `asRead`) leave it out, and the keys of the list
  include it.
- Tests: each rule of the schema (path and message); a DB test of each call; choice identity
  across a `PUT` (kept, added, removed, reordered, kind changed); the status rule (a new hidden
  status refused, a stored one kept, every id new on `POST`); hide, restore and enabled twice in
  a row; two parallel `PUT`s of one situation ending as one of the two, whole; a situation saved
  by the API read back by `ContentService.drawableSituations`; the guard (401, 403 password
  change, 403 `Origin`, both roles); the body limit (a 20 kB situation is not a 413, 20 kB on
  another admin path still is, over 64 kB here is); the author (set by each call that writes,
  changed by a second admin, kept by a second `DELETE` and by a restore of a situation that is not
  hidden, a body with `updatedByLogin` refused, and `null` for a row written before the column, by
  a test of the migration on the old schema).
