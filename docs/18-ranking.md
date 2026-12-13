# 18 — The ranking API (CAR-5)

Status: **contract for the game** (what the ranking is is decided in
[05-career.md](05-career.md), the score in [rules/rul-6-score.md](rules/rul-6-score.md);
the details below are the builder's call and are marked so). The types are in
`packages/shared/src/game-api.ts` (`RankingSubmissionRequest`, `RankingSubmission`,
`RankingTable`, `RankingRow`) and `career.ts` (`RankingEntry`). No new type, no new
error code, no migration.

Two calls:

| Call | Who | Purpose |
|------|-----|---------|
| `POST /api/careers/current/ranking` | The player, with the career token | Submits the ended career, once, with a nick |
| `GET /api/ranking` | Anyone | The table of one settings version |

## Submitting a career

`POST /api/careers/current/ranking` with `{ revision, nick }` (strict body). It acts on the
`summary` step, like the other calls act on their step (`08-tech.md`), and answers with the
whole `CareerView`: the summary now has `ranking: { submitted: true, entryId, nick, position }`.

Checks, in this order:

1. The body: a field it does not know, a `revision` that is not a whole number from 0 up,
   or a `nick` that is not a text of at most 200 characters is 400 `validation_failed`.
   This comes first because the career calls have no guard: the token is looked up by the
   service, after the body was read, as in CAR-3 and CAR-4. The shape of the body is public
   (this document and the types), so a caller without a token learns nothing from the 400.
2. The token: 401 `unauthorized`, as for every call about the career.
3. The protocol (CAR-2): a repeat of the call that was accepted last (same `revision`,
   same `nick` after the normalisation below) is not run twice; it gets the current view.
   A stale `revision`, or a call that does not fit the step (the career has not ended, so
   it is on another step), is 409 `conflict`.
4. The nick: NFC-normalised, then checked as the nickname of a career is
   (`nickname-rules.ts`): its length in code points within `nicknameMinLength` to
   `nicknameMaxLength` of the other settings, no control or invisible character, no
   separator other than a plain space, no space at either end or two in a row. A problem is
   400 `validation_failed` with the path `nick` and a message that never repeats the nick.
   *The builder's call:* a listed word in the nick is **not** refused. The mode of
   `10-admin-panel.md` masks it for the one who asks for it, in the ranking and in the
   summary, so the player sees what they typed.
5. A career that was submitted already: 409 `conflict` (a career can be submitted once, `05`).

A career that is not in the ranking is kept only for a time: a career without an entry that no
call changed for `abandonedCareerDays` (30 by default) is deleted, whether it ended or not
([08-tech.md](08-tech.md), the owner's decision of 2026-12-13). Until then the player can come
back to the summary (the main menu's "continue") and submit it. A submission after that time
gets the 401 of step 2, as any token of no career does; the game then forgets the token and
offers a new career.

What it stores, in one transaction, the career's revision update first (`moveCareer`, as in
CAR-3 and CAR-4), then the entry:

- `ranking_entries`: the nick (NFC), the score and its four components, the multiplier, the
  starting point id, the final stats, the end reason, the weeks survived and the career's
  settings version. The score is **computed on the server** from the career's state, with
  the weights and the multiplier of the career's own settings version, exactly as the
  summary shows it (`calculateScore`, RUL-6): nothing about the score comes from the client.
- The career keeps its summary step and its end time; only the revision goes up.

The unique `career_id` of the table is the second guard against a duplicate: two submissions
at once give one entry and one 409 or one repeat answer, never two rows.

## The position

`RankingSubmitted.position` is the place of the entry in **its own table** (the career's
settings version), counting the entries that are not removed:

- 1 + the number of entries with a higher score, or an equal score and an earlier
  `created_at`, or both equal and a smaller id (the id only makes the order total);
- it is **computed when the view is read**, so it moves when another player submits or an
  admin removes an entry; it is not stored.

*The builder's call:* every submission is accepted, whatever the place. The table shows the
best `rankingSize` entries (100 by default, other settings), but the entry of the 150th place
is stored (the moderator of ADM-9 sees all of them) and its summary says `position: 150`.

An entry an admin removed (ADM-9, [23-admin-ranking.md](23-admin-ranking.md)) is left out of
the places of the others. The summary of its player still shows the entry and says that it was
removed (the owner's decision of 2026-12-13): `RankingSubmitted.removed` is true, and `position`
is then the place it would have among the entries that are not removed, which the game does not
show.

## Reading the table

`GET /api/ranking?settingsVersion=n`, public. Rate limited per IP as every call, and
`Cache-Control: no-store`, because the answer depends on the token.

- Without `settingsVersion` it is the **current** table: the newest gameplay settings
  version. `settingsVersion` must be a whole number from 1 up, otherwise 400
  `validation_failed`.
- A version without a table is 404 `not_found`. A version has a table when it is the
  current one (an empty table is a table, for the empty state of GAME-11) or when it has at
  least one entry that is not removed.
- The answer is a `RankingTable`:
  - `settingsVersion` and `current` (true only for the newest version);
  - `rows`: the best `rankingSize` entries that are not removed, `position` from 1 in the
    order above, each with `entryId`, `nick`, `score` and `startingPoint` (`{ id, name }`
    from the settings of that version);
  - `versions`: every version that has a table, newest first;
  - `ownEntryId`: the id of the entry of the career whose token came with the request, when
    that entry belongs to this table (this settings version) and is not removed, otherwise
    null. It is set also when the entry lies past the `rankingSize` rows, so the game can
    say "your place is 150"; the place itself is in the summary of the career.
- The token is optional here. A missing, malformed or unknown token is **ignored** (the
  table still answers, `ownEntryId` null), because this is a public page and a stale token
  in a browser must not break it. *The builder's call.*
- Streamer mode (`x-streamer-mode: 1`): every nick goes through the same masking as the
  other nicks of the game (a listed word anywhere in it masks the whole nick), and the
  starting point name is masked as text. Without the header nothing is masked.
- The query is one read of the index `(settings_version_id, score desc, created_at)` for the
  rows, and one count for the position. No migration.

## Not here

- Removing an entry and the moderator's screen are ADM-9 ([23-admin-ranking.md](23-admin-ranking.md)).
- The ranking screen and the nick field of the summary are GAME-10 and GAME-11.
- A table per settings version is a consequence of the settings version of the entry; nothing
  moves entries between versions.
