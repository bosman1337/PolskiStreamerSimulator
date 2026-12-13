# 16 — Admin content API (ADM-3)

Status: **contract for the panel** (what to store is decided in
[10-admin-panel.md](10-admin-panel.md) and [05-career.md](05-career.md); the details below
are the builder's call and are marked so). The types are in
`packages/shared/src/admin-content.ts`.

It covers the five kinds of content that are not situations or settings:

| Content          | Path                          | Hidden or removed                    |
| ---------------- | ----------------------------- | ------------------------------------ |
| Statuses         | `/api/admin/statuses`         | Hidden, never removed (`08-tech.md`) |
| Sponsors         | `/api/admin/sponsors`         | Hidden, never removed (`08-tech.md`) |
| Nickname phrases | `/api/admin/nickname-phrases` | Removed                              |
| Chat messages    | `/api/admin/chat-messages`    | Removed                              |
| Masked words     | `/api/admin/masked-words`     | Removed                              |

Situations are SIT-1 ([21-admin-situations.md](21-admin-situations.md)) and the gameplay and
other settings (equipment prices and levels included) are ADM-4
([17-admin-settings.md](17-admin-settings.md)). Neither is here.

Every call sits behind the guard of [14-admin-auth.md](14-admin-auth.md): 401 `unauthorized`
without a session, 403 `password_change_required` while the first password is in place. Both
roles may call everything here (`10-admin-panel.md`). A call that changes something is
refused with 403 `forbidden` for a foreign `Origin`, as there.

## Calls

The same five for every kind. `{path}` is the path of the table above.

| Call                 | Success | Body of the answer                    |
| -------------------- | ------- | ------------------------------------- |
| `GET {path}`         | 200     | `AdminContentList<Item>`: `{ items }` |
| `GET {path}/{id}`    | 200     | the item                              |
| `POST {path}`        | 201     | the new item                          |
| `PUT {path}/{id}`    | 200     | the item as stored                    |
| `DELETE {path}/{id}` | 204     | none                                  |

And for statuses and sponsors only:

| Call                       | Success | Body of the answer       |
| -------------------------- | ------- | ------------------------ |
| `POST {path}/{id}/restore` | 200     | the item, `hidden` false |

- Bodies are JSON, at most 16 kB (the limit of the API; a situation may take 64 kB, `21-admin-situations.md`), with exactly the fields of the `…Input` type of the
  shared file. A field that is missing, of another type or unknown is a 400
  `validation_failed`, as everywhere.
- `PUT` replaces the whole item (there is no partial update), so a form sends all its fields.
  Two admins editing the same item: the last write wins. Each status and sponsor carries
  `updatedAt`, so a later task can add a precondition without changing the shape.
- `DELETE` on a status or a sponsor **hides** the item: `hidden` becomes true, the item stays
  in the list and in the database, and `PUT` still works on it. It is idempotent: a second
  `DELETE` of a hidden item is 204 again, as the item still exists. `POST …/restore` brings it
  back, and on an item that is not hidden it is 200 with the item as it is.
- `DELETE` on the others removes the row, and a second `DELETE` is 404. That is safe because a
  nickname, a viewer name and a cast are kept with a career's step as text, the masking reads the
  list of words at every view, and the stream chat keeps the line it showed as text, never as the
  id of a row of `chat_messages` (a requirement for CAR-6).
- What hiding does: a hidden sponsor is not offered any more. A hidden status cannot be named by
  a new or a changed effect (here) or a new requirement (SIT-1); content that already names it
  still grants or requires it, and a career that holds it, or whose pending step names it,
  keeps working. SIT-1 shows in the editor that an effect names a hidden status.
- An id that does not exist, or is not an id, is a 404 `not_found` on every call.
- The list is not paged (the owner writes the content by hand, a few hundred rows at most; bulk
  import is outside the first version). Items are sorted by name, or by text, in the Polish
  alphabet, then by id. It includes the hidden ones; the panel filters.
- Every answer has `Cache-Control: no-store`.

## What is checked on every text

A text is trimmed and turned into NFC when it arrives (`rul-7-texts.md`, call 7), and the API
answers with that stored form. Lengths count code points. The limits are in
`ADMIN_CONTENT_LIMITS`. A text is one line and holds no control character and no invisible format character (the
zero-width space, for one, could hide a word from the masking); the joiner of emoji is allowed.

Placeholders (`04-events.md`, `rul-7-texts.md` rule 2 and call 5) are checked with the rule the
game uses to fill them, so a text that is saved can always be filled:

| Field                         | Placeholders allowed                                                   |
| ----------------------------- | ---------------------------------------------------------------------- |
| Status or sponsor name        | none (a name is shown as it is, and masked as a name)                  |
| Status or sponsor description | `{{nazwa}}`, `{{nazwa2}}`, `{{nazwa3}}`, `{{gracz}}`, `{{gracz:a\|b}}` |
| Chat message                  | `{{gracz}}` only                                                       |
| Nickname phrase, masked word  | none                                                                   |

An unknown placeholder, a `{{` that is not closed and a `{{…}}` where none is allowed are a 400
`validation_failed` with the path of the field. The message never repeats the text.

## The content

### Statuses

`AdminStatus`: `id`, `name`, `description`, `effects`, `hidden`, `createdAt`, `updatedAt`,
`updatedByLogin`.
Body: `{ name, description, effects }`.

| Field         | Rule                                                                                                                                                                                                                                                                                                |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`        | 1 to 60 characters. Unique among the items that are not hidden, whatever the case: the editors of situations choose a status from a list of names, and a player sees the name. Checked on `POST`, on `PUT` of an item that is not hidden and on `restore`; a name that is taken is a 409 `conflict` |
| `description` | 0 to 500 characters                                                                                                                                                                                                                                                                                 |
| `effects`     | 0 to 20 effects of the weekly kinds only: `growth` and `weeklyPayment` (`StatusEffect`). A status may have none: it can unlock situations and choices without a passive effect                                                                                                                      |

### Sponsors

`AdminSponsor`: `id`, `name`, `description`, `odklejka`, `effects`, `hidden`, `createdAt`,
`updatedAt`, `updatedByLogin`. Body: `{ name, description, odklejka, effects }`.

| Field                 | Rule                                                                                                                         |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `name`, `description` | as a status, the name unique among the sponsors that are not hidden                                                          |
| `odklejka`            | `{ from, to }`, whole numbers, 0 ≤ from ≤ to ≤ 100                                                                           |
| `effects`             | 1 to 20 effects of any kind of the catalog without a duration (`SponsorEffect`); the weekly ones last as long as the sponsor |

### Effects

Checked for statuses and sponsors, and by SIT-1 for outcomes. Every number is a whole number.

| Effect                                    | Rule                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| `money`, `subscriptions`, `weeklyPayment` | `amount` not 0, at most `maxEffectAmount` either way                                  |
| `subscriptionsPercent`                    | `percent` not 0, at most `maxEffectPercent` either way; `minimum` null or 0 or more   |
| `odklejka`                                | `amount` not 0, between −100 and 100                                                  |
| `growth`                                  | `percent` not 0, at most `maxEffectPercent` either way                                |
| `equipment`                               | `item` one of the four items; `levels` not 0, at most `maxEquipmentLevels` either way |
| `grantStatus`                             | `statusId` of a status that exists and is not hidden                                  |
| `endCareer`                               | no fields                                                                             |

An effect that moves nothing is refused, as it is a slip. The check of `grantStatus` is on a set,
not on a position: every `statusId` that the stored item did not name yet must be of a status
that exists and is not hidden, else 400 `validation_failed` on `effects.N.statusId`. A `statusId`
the stored item already names passes whatever happened to that status since, so moving an effect
in the list or saving a sponsor unchanged creates no new reference. SIT-1 gets the same rule.

### Nickname phrases

`AdminNicknamePhrase`: `id`, `text`, `kind` (`beginning` or `ending`), `maskedWords`,
`updatedByLogin`.
Body: `{ text, kind }`.

| Field     | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`    | 1 character to the longest nickname minus two (the longest nickname is an other setting, 20 by default, so 18): a nickname joins a beginning and an ending with an underscore and must fit. Long enough that the phrase, `_` and the shortest phrase of the other kind make at least the shortest nickname (another setting, 3 by default, which any phrase reaches). Letters and digits only (`\p{L}`, `\p{N}`), as the generator joins the parts with `_` |
| `kind`    | `beginning` or `ending`                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Duplicate | The same `kind` and `text`, whatever the case, is a 409 `conflict`                                                                                                                                                                                                                                                                                                                                                                                          |

The two length rules keep every nickname the generator draws within the nickname limits
(`17-admin-settings.md`, "What is checked: the other settings", which checks the same from
the side of the settings):

- The shortest phrase of the other kind is read from the list as stored, without the
  phrase that is changed. With no phrase of the other kind, there is nothing to compare.
- Both rules read the limits after taking the lock of the phrase writes, which a change of
  the limits takes too.
- A text that breaks either is a 400 `validation_failed` with the path `text`. The message
  gives the bound, never the text.

`maskedWords` is the warning of `10-admin-panel.md`: the masked words the phrase holds anywhere
inside, whatever the case (the rule for nicknames, `rul-7-texts.md` rule 11). It is answered
with the list and with every write, so the panel shows the warning at the editor and in the list,
and it follows the masked words as they change. The phrase is saved all the same.

The list always keeps at least one beginning and one ending. The generator serves the player's
nickname field, the side characters (`{{nazwa}}`) and the viewers of the chat (RUL-7 rule 5), so
without one of them every call that draws a cast would answer 503. `DELETE` of the last beginning
or the last ending is a 409 `conflict`, and so is a `PUT` that changes the `kind` of the last
phrase of its kind. The 503 of RUL-7 call 9 stays as a second guard, for a database that had no
phrases to begin with.

### Chat messages

`AdminChatMessage`: `id`, `text`, `odklejka`, `moment`, `updatedByLogin`. Body: `{ text, odklejka, moment }`.

| Field      | Rule                                                     |
| ---------- | -------------------------------------------------------- |
| `text`     | 1 to 200 characters, `{{gracz}}` is the only placeholder |
| `odklejka` | `{ from, to }`, 0 ≤ from ≤ to ≤ 100                      |
| `moment`   | `any`, `success`, `failure` or `critical`                |

### Masked words

`AdminMaskedWord`: `id`, `word`, `stem`, `updatedByLogin`. Body: `{ word, stem }`.

| Field     | Rule                                                                                                                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `word`    | 1 to 40 characters, letters and digits only (running text is matched word by word, so an entry with a space or a dash could never match). The API turns it into lower case, so "Kabanos" is stored as "kabanos" |
| `stem`    | true when the entry also covers the inflected forms                                                                                                                                                             |
| Duplicate | The same word is a 409 `conflict`                                                                                                                                                                               |

## Errors of these calls

| Case                                                                                 | Status | `error`                             |
| ------------------------------------------------------------------------------------ | ------ | ----------------------------------- |
| No session, or it has expired                                                        | 401    | `unauthorized`                      |
| The first password is still in place                                                 | 403    | `password_change_required`          |
| A foreign `Origin` on a call that changes something                                  | 403    | `forbidden`                         |
| The item does not exist                                                              | 404    | `not_found`                         |
| A body that is not valid, a text rule or an effect rule broken                       | 400    | `validation_failed`, with `details` |
| A phrase, a masked word or a status or sponsor name that is already there            | 409    | `conflict`                          |
| A change that would leave the game without a beginning or an ending of the nicknames | 409    | `conflict`                          |

## Not in this task

- The change trail: nothing in the documents asks for one on content. `createdAt` and
  `updatedAt` are kept. The login of the admin who made the last change is kept as well since
  ticket #31 and every item shows it as `updatedByLogin` (a login, or `null` for an item written
  before it was kept; never part of a body): see [20-career-journal.md](20-career-journal.md).
  The gameplay settings have their own versions (ADM-4), and the ranking records who removed an
  entry (ADM-9).
- The dashboard counts and the coverage of the odklejka scale (`10-admin-panel.md`, "Panel
  screens"): they are read from this content later, with the situations (SIT-3).
- The two launch statuses and the launch content (CNT tasks).
