# 23 — Ranking moderation API (ADM-9)

Status: **contract for the panel**. What moderation is, is decided in
[10-admin-panel.md](10-admin-panel.md) ("Ranking moderation"): an admin sees every ranking entry
with its nick, score, components and the career log behind it, and can remove an entry; a removal
is recorded with the admin's login and the time. The ranking itself is
[18-ranking.md](18-ranking.md), the career log and journal [20-career-journal.md](20-career-journal.md),
the chat [19-chat.md](19-chat.md). The details below are the builder's call and are marked so.

The types are in `packages/shared/src/admin-ranking.ts`. They build on `RankingEntry`
(`career.ts`) and on `CareerView` and `OutcomeStep` (`game-api.ts`). **No migration**:
`ranking_entries.removed_at` and `removed_by_login` (API-1), `career_log` and `career_events`
(ticket #31) hold all of it. No new error code.

Both roles may moderate ("Ranking moderation: Admin", and the superadmin can do everything an
admin can). Every call sits behind the guard of [14-admin-auth.md](14-admin-auth.md):
- 401 `unauthorized` without a session;
- 403 `password_change_required` while the first password is in place.

A call that changes something is refused with 403 `forbidden` for a foreign `Origin`, as there.
Every answer has `Cache-Control: no-store`, the refusals of the guard included.

## Calls

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET /api/admin/ranking/entries` | 200 | `AdminRankingPage`: one page of the entries of one settings version |
| `GET /api/admin/ranking/entries/:id` | 200 | `AdminRankingEntryDetail`: the entry, its career and what the player did |
| `DELETE /api/admin/ranking/entries/:id` | 204 | none |
| `POST /api/admin/ranking/entries/:id/restore` | 200 | `AdminRankingEntry`, `removal` null |

- An id that is not a UUID, or that no entry has, is 404 `not_found` on every call, as in
  [16-admin-content.md](16-admin-content.md).
- `restore` takes no body.

## The list

`GET /api/admin/ranking/entries` with the query `AdminRankingQuery`. Every parameter is optional:

| Parameter | Meaning | Default |
|-----------|---------|---------|
| `settingsVersion` | The table: a settings version, a whole number from 1 | The current version, the newest |
| `nick` | Only the entries whose nick contains this text, whatever the case | No filter |
| `state` | `all`, `shown` (not removed) or `removed` | `all` |
| `sort` | `place`: the order of the table (the best score first, the earlier entry ahead on a tie, then the id); `newest`: the latest entries first | `place` |
| `page` | The page, from 1 | 1 |
| `pageSize` | Entries per page, 1 to 100 | 50 |

- An unknown parameter, or a value outside these, is a 400 `validation_failed` with the
  parameter as the `path`.
- A settings version that does not exist is a 404 `not_found`. A version without entries is an
  empty page. The public table differs here: it needs an entry that is not removed (18), while
  the moderator can open any version.
- `nick` is trimmed and put into NFC.
  - Empty, it filters nothing.
  - It is at most 100 characters (code points); a longer one is a 400.
  - It matches anywhere in the stored nick, whatever the case: the lower case of the database
    folds Polish letters (20).
  - `%`, `_` and `\` in it match themselves.
- A page past the last one is empty, and `total` still counts every entry that matches.

The answer, `AdminRankingPage`:

- `settingsVersion` of the page, and `current`, true for the newest version;
- `versions`: the current version and every version with at least one entry, removed or not,
  newest first, for the picker of the panel;
- `items`: the entries of the page, each an `AdminRankingEntry`;
- `total`: the entries that match the filters; `page` and `pageSize` as used.

### An entry

`AdminRankingEntry` is the shared `RankingEntry`, plus three fields. `RankingEntry` holds the id,
the career id, the nick, the settings version, the starting point id, the score line by line,
the final stats, the end reason, the weeks survived, the time, and `removal` (`{ at, by }`, or
null). The three fields are:

- `place`: the place in its table among the entries that are not removed, by the rule of 18
  (1 and the entries ahead of it); `null` for a removed entry;
- `startingPoint`: `{ id, name }`, with the name from the settings of the entry's version. An
  admin cannot read old settings versions: that API is for the superadmin only;
- `nickMasked`: true when streamer-friendly mode masks this nick, because a word of the masked
  list is in it anywhere (10, "Matching in nicknames"). The panel can mark such a nick for a
  look. *Builder's call.*

The nick is shown as stored and is never masked here: the moderator has to see what the player
typed.

The score is rebuilt from the row, and nothing is calculated again: the moderator sees what the
ranking holds.

| Part | Where it comes from |
|------|---------------------|
| `value` of each line | The final stats: subscriptions, money, the equipment levels above 1 of the four items, the weeks survived |
| `weight` of each line | The score weights of the entry's settings version |
| `points` of each line | As stored |
| `sum` | The stored points, added up |
| `multiplierPercent` and `total` | As stored |

## One entry and its career

`GET /api/admin/ranking/entries/:id` answers `AdminRankingEntryDetail`, with three parts.

**`entry`** is the `AdminRankingEntry`, as in the list.

**`career`** is the career behind the entry, as its player sees it now. It is a `CareerView`
(the summary step) with streamer-friendly mode off:
- the nickname and the starting point;
- the final stats;
- the statuses held and the weekly effects working at the end;
- the sponsor of the last deal;
- the summary, with the score and the last settlement.

**`timeline`** is what the player did, in the order it happened: by `created_at`, as 20 says,
and a choice before an event in the same millisecond. It has three kinds of item:

| Kind | Source | What it holds |
|------|--------|---------------|
| `choice` | A row of `career_log` | The step number and the week. The situation as `{ id, title }`: its internal title as it is now. `outcome`: an `OutcomeStep` as the player saw it |
| `sponsorAnswer` | A row of `career_events` | The week, whether the offer was accepted, and the sponsor with the name the offer showed |
| `purchase` | A row of `career_events` | The week, the item, the level it reached and the money paid |

The `outcome` of a choice holds:
- the label of the choice;
- the roll (`check`: roll, modifier, threshold and tier; null for a choice without a roll);
- the text of the outcome and the cost;
- the effects, and the stats before and after;
- how the career ended, when it ended there;
- the chat that reacted (19).

Its texts are filled with the career's nickname and cast, and they are not masked. The texts
the player saw are in the outcome; the situation's own text, as it is now, is in the situations
editor.

The settlements of the weeks are not kept, except the last one, which is in the summary
(`career.step.lastSettlement`). The timeline holds the player's decisions.

The career is never missing. A career with a ranking entry is never deleted, whether the entry
is removed or not: the foreign key is `RESTRICT` (18, 20), and the sweep of CAR-7 skips such a
career (`08-tech.md`).

*Builder's note:* the outcome of a choice is the stored step of the log (`career_log.outcome`,
a `StoredOutcome`). It is read through its schema, as the game reads a stored step, and made into
a view by the code that makes the outcome step of the game (`step-view.ts`), without masking.

## Removing and restoring

`DELETE /api/admin/ranking/entries/:id` removes the entry from the ranking:
- `removed_at` is set to now and `removed_by_login` to the login of the session that made the
  call (10: "Removal is recorded with the admin's login and the time"). The answer is 204.
- It is idempotent. On a removed entry it is 204 again and changes nothing: the time and the
  login of the first removal stay. It is one statement:
  `UPDATE … WHERE id = $1 AND removed_at IS NULL`.
- The entry, its career and its log stay in the database. Nothing else changes: not the score,
  not the nick.

`POST /api/admin/ranking/entries/:id/restore` brings the entry back:
- Both columns are cleared, and the entry is shown again. The answer is 200 with the entry:
  `removal` null and its place again.
- On an entry that is not removed it is 200 with the entry as it is.
- The record of the removal goes with it. The database keeps the current removal only, not a
  history (see "Not in this task").

### What a removal does to the ranking

No place is stored, so nothing is counted again: every place is worked out when it is read
(18).

- The public table (`GET /api/ranking`) leaves the entry out at once, and every entry behind it
  moves up one place. The `ownEntryId` of its player is null.
- An archived table (an older settings version) whose last shown entry is removed has no table
  any more. It leaves `versions`, and asking for it is a 404 (18). Restoring an entry brings
  the table back.
- The player's summary says that the entry was removed (below). The career cannot be submitted
  again, because a career is submitted once (18, check 5).
- A restored entry goes back where its score and its time put it, since neither changed. Its
  place is the old one unless other entries came in ahead of it meanwhile.
- In the panel's list a removed entry has `place: null`, and the places of the others are counted
  without it.

### The player's summary

18 left it to ADM-9 whether the summary of a removed entry says so. It does: the owner decided on
2026-12-13 that the player is told, rather than left to find the entry missing from the table.
`RankingSubmitted` gains `removed: boolean`:

- true when a moderator removed the entry. `position` is then the place the entry would have
  among the entries that are not removed, and the game does not show it. Instead the career
  summary (GAME-10, which shows the place today) says that the entry was removed by moderation;
  the text is the game's. The ranking table (GAME-11) needs nothing new: a removed entry is not
  in its rows, and `ownEntryId` is null for it (18);
- false otherwise.

The field is additive, and a game that does not know it ignores it. It is added to the type by
the implementation of ADM-9, together with the code that sets it (`step-view.ts`), so the build
never has a field that nothing sets.

## Concurrency (builder's call)

No advisory lock. A removal and a restore are each one statement on one row, and no rule spans
two entries: places are worked out when they are read.

- Two moderators removing the same entry: the first removal keeps its time and login.
- A restore and a removal at the same time: the last statement wins, as two clicks in a row
  would.
- A removal during a submission or a read of the table: the read sees the entry either shown
  or removed, never anything in between.

The lock numbers stay as they are (7301 to 7306).

## What is written to the log

One `info` line per removal or restore that changes an entry: the action, the id of the entry
and the id of the admin's account. Never the login or the nick: `08-tech.md` allows no personal
data in the logs beyond IP addresses.

## Errors of these calls

| Case | Status | `error` |
|------|--------|---------|
| No session, or it has expired | 401 | `unauthorized` |
| The first password is still in place | 403 | `password_change_required` |
| A foreign `Origin` on a call that changes something | 403 | `forbidden` |
| A query parameter that is unknown or not valid | 400 | `validation_failed`, with `details` |
| A settings version that does not exist | 404 | `not_found` |
| No entry with that id | 404 | `not_found` |
| The page of an entry only: a text of its career cannot be filled, a fault of the content ([rul-7-texts.md](rules/rul-7-texts.md), call 9) | 503 | `service_unavailable` |

The messages never repeat a value from the request. A fault of the content is answered as the
game's view of the same career answers it, and the log names the text; the admin fixes the
content, and the list keeps working.

## For the panel

The screen "Ranking" (10: "Entries with their career log, removal") is for both roles.

- **The list.** A picker of the versions (`versions`, the current one first), a search field for
  the nick, the state filter, the two orders, and pages. Each row shows:
  - the place, or "usunięty" with the login and the time of the removal;
  - the nick, marked when `nickMasked`;
  - the score, the starting point, the weeks survived, the end reason and the date.
- **The page of an entry.** The entry with its score line by line, the career (`career`), and
  the timeline week by week: the choices with the roll and the outcome, the sponsor answers and
  the purchases. A 503 there says that the career cannot be shown now. The actions below still
  work then, since they do not read the career, so the panel keeps them within reach.
- **Actions.** "Usuń" asks for confirmation. "Przywróć" is on a removed entry.

## Not in this task

- A reason for a removal, and a history of removals and restores. 10 records only the login
  and the time of a removal; a reason or a history would be a migration and the owner's call.
- Editing a nick, or removing a nick but keeping the entry: 10 decides the removal of the entry.
- Deleting an entry and its career from the database: a removed entry stays, so that it can be
  restored.
- Removing many entries at once.
- An index for the nick search, such as a trigram index. The entries of one version are read
  through the index of the table and then filtered; an index would be a migration, if the search
  is ever slow.
- The panel screen (Frontend) and the game's text for a removed entry (the career summary,
  GAME-10).
