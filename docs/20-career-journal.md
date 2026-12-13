# 20 — The author of content changes, the career journal and the unique names

Status: **contract** (ticket #31, approved by the owner on 2026-12-13 as one additive
migration, `20261213120000_content_author_career_events_names`). Decided by the owner in
[10-admin-panel.md](10-admin-panel.md): the moderator of the ranking sees the career log
behind an entry. What is new here is what the database keeps for that and for the content
editors. No new route and no new error code; the one change of a type in `@pss/shared` is the field
`updatedByLogin` of the five admin content types (part 1).

| Part | What                                                                                   | Written by                                  |
| ---- | -------------------------------------------------------------------------------------- | ------------------------------------------- |
| 1    | `updated_by_login` on the five content tables                                          | The content API (ADM-3), PR 2 of this task  |
| 2    | The journal of a career: `career_events`                                               | The career calls (CAR-4), PR 2 of this task |
| 3    | A unique phrase per kind and text, whatever the case                                   | The database; the API already checks it     |
| 4    | A unique name among the shown statuses and among the shown sponsors, whatever the case | The database; the API already checks it     |

## 1. Who made the last change to content

A nullable `updated_by_login TEXT` on `statuses`, `sponsors`, `nickname_phrases`,
`chat_messages` and `masked_words`. `situations` got the same column later, with the same rules
(SIT-1, approved by the owner on 2026-12-13); which of its calls write it, and its two types
`AdminSituation` and `AdminSituationSummary`, are in
[21-admin-situations.md](21-admin-situations.md) ("Who changed it last").

- It holds the **login** of the admin who made the last change, copied the way
  `settings_versions.created_by_login` is: it stays readable after the admin is removed.
- **Written by the API, never taken from the request.** The login is the one of the session
  that made the call (`CurrentAdmin`). A body that carries the field is refused as any unknown
  field is.
- Every write sets it: create, update, and for statuses and sponsors also hide and restore
  (`deleted_at` is a change). Nothing else writes it.
- `NULL` means the row was written before the author was kept. Nothing is filled in for the old
  rows: the author of an earlier change is not known.
- A removed phrase, chat message or masked word is gone with its author: this is a trail of the
  last change of a row that exists, not an audit log. (`created_at` and `updated_at` stay as
  they are; the table of a full history is not part of this task.)
- **The API shows it**: every item of the admin views of [16-admin-content.md](16-admin-content.md)
  has `updatedByLogin` (`string | null`) in the answer of `GET`, `POST` and `PUT` and in the
  list; the five `Admin*` types of `@pss/shared` carry it. It is not part of any `…Input` body.
  The field is new in the answer, so a panel that does not know it ignores it. Showing it on the
  screens is a task of the panel (Frontend).

## 2. The journal of a career

Two kinds of what the player does between steps leave no trace today: the answer to a sponsor
offer (a declined offer leaves nothing at all in `career_log`) and the equipment bought between
streams. The moderator of the ranking (ADM-9) needs them to judge a suspicious score, so they
are kept in the new table `career_events`: one row per such call.

| Column                       | Meaning                                                                                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                         |                                                                                                                                                                                    |
| `career_id`                  | The career. `ON DELETE CASCADE`: the journal goes with the career                                                                                                                  |
| `revision`                   | The revision the career had **after** the call that wrote the row (`careers.version`, `moveCareer` writes it). A call writes at most one row, so `(career_id, revision)` is unique |
| `kind`                       | `sponsor_accepted`, `sponsor_declined` or `purchase`                                                                                                                               |
| `week`                       | The week of the career when the call was made                                                                                                                                      |
| `sponsor_id`, `sponsor_name` | Of a sponsor answer: the sponsor, and the name **the offer showed** (the sponsor can be renamed later). `ON DELETE RESTRICT`: a sponsor is hidden, never removed                   |
| `item`, `level`, `cost`      | Of a purchase: the item (`microphone`, `camera`, `computer`, `monitor`), the level it reached, the money paid                                                                      |
| `created_at`                 |                                                                                                                                                                                    |

The database keeps the shape (CHECK `career_events_fields`): a sponsor answer has the sponsor
and its name and none of the purchase fields; a purchase has all three of its fields (the level
from 2 up, the cost not negative) and no sponsor. `revision` and `week` are at least 1.

### When a row is written

- `POST /api/careers/current/sponsor`: a row `sponsor_accepted` or `sponsor_declined`, with
  the sponsor of the stored offer (`sponsorOffer.sponsor`, as the player saw it).
- `POST /api/careers/current/purchase`: a row `purchase`, with the item, the level after the
  purchase and the price paid.
- It is written **in the transaction of the call, after `moveCareer`** (the same place as the
  log row of a choice and the statuses it grants): the career and the journal never disagree.
  A call that loses a race (409), is refused (400, 401, 422) or is a repeat of the call that
  made the current step (answered from the stored step, nothing runs) writes nothing.
- The other calls (`continue`, `next-week`, the choice, the ranking) write no event: the career
  log already holds the choices, and the rest is reached by the steps.

### What the moderator reads (ADM-9)

For the career of an entry: `career_log` (the steps, by `step_number`) and `career_events`
(by `revision`). They are two lists; the order between them is `created_at`, then `revision`.
The order by `created_at` is reliable: the successful calls of one career run one after the
other (each reads what the previous one committed before it opens its own transaction), so no
column is needed on `career_log` to sort the two lists together. How ADM-9 shows them is its own
contract, [23-admin-ranking.md](23-admin-ranking.md). Nothing in the journal is personal: no token, no
address, no browser data; the nick of the player is in the career and in the entry as before.

Retention follows the career: a career without a ranking entry that no call changed for the
configured days is deleted with its journal, whether it ended or not (CAR-7,
[08-tech.md](08-tech.md)); a career that has a ranking entry is never deleted (`RESTRICT`), so the
journal behind an entry stays as long as the entry.

## 3 and 4. Unique names and phrases

The API already refuses a second phrase or name that differs only in case (409 `conflict`,
[16-admin-content.md](16-admin-content.md)): it reads the list and compares in lower case, and
the writes of statuses and sponsors take an advisory lock. The database now keeps the same
rule, so a race or another writer cannot break it:

| Index                                                                 | Rule                                                                                                                        |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `nickname_phrases_kind_lower_text_key` on `(kind, lower(text))`       | One phrase per kind and text, whatever the case. The older `nickname_phrases_kind_text_key` stays (it is what Prisma knows) |
| `statuses_shown_name_key` on `lower(name)` where `deleted_at IS NULL` | One shown status per name                                                                                                   |
| `sponsors_shown_name_key` on `lower(name)` where `deleted_at IS NULL` | One shown sponsor per name                                                                                                  |

A hidden status or sponsor keeps its name and may repeat a shown one; showing it again is
refused while the name is taken, as the API already does. When the index refuses a write that the
check let by, the API answers the same 409 `conflict` with the same message as the check.
`lower()` of the database follows its locale (`en_US.utf8` in the image all environments use), so
Polish capitals fold the way `toLowerCase()` of the API folds them.

## The migration

- **Additive and backward compatible** ([08-tech.md](08-tech.md), "Database migrations"):
  nullable columns, a new table, new unique indexes that refuse only what the previous API
  version already refuses itself. Nothing is changed or deleted. The previous version keeps
  working against the new schema, so the deploy order (migrate first) is safe, and so is
  rolling back to the previous image.
- **Checked** on a database with the old schema and rows in every touched table (the rows stay,
  the author is `NULL`, the journal is empty), and on a database with duplicates (below).
- **Duplicates stop it, and change nothing.** The first statement looks for what would break
  the indexes and raises one error naming all of it (the shown statuses and sponsors that share
  a name, the phrases that share a kind and a text, in lower case). The migration is one
  transaction, so nothing is applied; the deploy stops with the old version running
  ([docker/README.md](../docker/README.md#migration-failed-exit-code-3)). Fix the content in the
  panel (rename or hide one of the two), mark the failed attempt as rolled back (without it
  every later deploy stops with P3009, step 3 of that section) and deploy again. To look before the deploy, this
  read-only query lists the same (no row means no duplicates):

  ```sql
  SELECT 'status' AS what, lower(name) AS value, count(*) FROM statuses WHERE deleted_at IS NULL GROUP BY lower(name) HAVING count(*) > 1
  UNION ALL
  SELECT 'sponsor', lower(name), count(*) FROM sponsors WHERE deleted_at IS NULL GROUP BY lower(name) HAVING count(*) > 1
  UNION ALL
  SELECT 'phrase ' || kind, lower(text), count(*) FROM nickname_phrases GROUP BY kind, lower(text) HAVING count(*) > 1;
  ```

- **Rolling back** is deploying the previous image tag again; the schema stays. The statements
  that undo the migration by hand are in its header, for the case someone needs the old schema
  back. They lose the journal and the authors.
- The tables are small (content written by hand), so the indexes are built inside the
  transaction; `CONCURRENTLY` is not needed.

## Not in this task

- The moderator's screen and the removal of an entry: ADM-9.
- Showing the author in the admin views and the panel (part 1).
- An index of the ranking beyond the one it has (proposal 5 of the migration list was set aside
  by the owner).
