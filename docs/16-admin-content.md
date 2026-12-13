# 16 — Admin content API (ADM-3)

Status: **contract for the panel** (what to store is decided in
[10-admin-panel.md](10-admin-panel.md) and [05-career.md](05-career.md); the details below
are the builder's call and are marked so). The types are in
`packages/shared/src/admin-content.ts`.

It covers the five kinds of content that are not situations or settings:

| Content | Path | Hidden or removed |
|---------|------|-------------------|
| Statuses | `/api/admin/statuses` | Hidden, never removed (`08-tech.md`) |
| Sponsors | `/api/admin/sponsors` | Hidden, never removed (`08-tech.md`) |
| Nickname phrases | `/api/admin/nickname-phrases` | Removed |
| Chat messages | `/api/admin/chat-messages` | Removed |
| Masked words | `/api/admin/masked-words` | Removed |

Situations are SIT-1 and the gameplay and other settings (equipment prices and levels
included) are ADM-4. Neither is here.

Every call sits behind the guard of [14-admin-auth.md](14-admin-auth.md): 401 `unauthorized`
without a session, 403 `password_change_required` while the first password is in place. Both
roles may call everything here (`10-admin-panel.md`). A call that changes something is
refused with 403 `forbidden` for a foreign `Origin`, as there.

## Calls

The same five for every kind. `{path}` is the path of the table above.

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET {path}` | 200 | `AdminContentList<Item>`: `{ items }` |
| `GET {path}/{id}` | 200 | the item |
| `POST {path}` | 201 | the new item |
| `PUT {path}/{id}` | 200 | the item as stored |
| `DELETE {path}/{id}` | 204 | none |

And for statuses and sponsors only:

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `POST {path}/{id}/restore` | 200 | the item, `hidden` false |

- Bodies are JSON, at most 64 kB, with exactly the fields of the `…Input` type of the
  shared file. A field that is missing, of another type or unknown is a 400
  `validation_failed`, as everywhere.
- `PUT` replaces the whole item (there is no partial update), so a form sends all its fields.
  Two admins editing the same item: the last write wins. Each status and sponsor carries
  `updatedAt`, so a later task can add a precondition without changing the shape.
- `DELETE` is idempotent. On a status or a sponsor it **hides** the item: `hidden` becomes
  true, the item stays in the list and in the database, `PUT` still works on it and `restore`
  brings it back. On the others it removes the row, and a second `DELETE` is 404.
  Neither stops the game: a hidden status or sponsor is not drawn or offered any more, and
  a career that holds it, or whose pending step names it, keeps working.
- An id that does not exist, or is not an id, is a 404 `not_found` on every call.
- The list is not paged (the owner writes the content by hand, a few hundred rows at most; bulk
  import is outside the first version). Items are sorted by name, or by text, in the Polish
  alphabet, then by id. It includes the hidden ones; the panel filters.
- Every answer has `Cache-Control: no-store`.

## What is checked on every text

A text is trimmed and turned into NFC when it arrives (`rul-7-texts.md`, call 7), and the API
answers with that stored form. Lengths count code points. The limits are in
`ADMIN_CONTENT_LIMITS`. A text holds no control character.

Placeholders (`04-events.md`, `rul-7-texts.md` rule 2 and call 5) are checked with the rule the
game uses to fill them, so a text that is saved can always be filled:

| Field | Placeholders allowed |
|-------|----------------------|
| Status or sponsor name | none (a name is shown as it is, and masked as a name) |
| Status or sponsor description | `{{nazwa}}`, `{{nazwa2}}`, `{{nazwa3}}`, `{{gracz}}`, `{{gracz:a\|b}}` |
| Chat message | `{{gracz}}` only |
| Nickname phrase, masked word | none |

An unknown placeholder, a `{{` that is not closed and a `{{…}}` where none is allowed are a 400
`validation_failed` with the path of the field. The message never repeats the text.

## The content

### Statuses

`AdminStatus`: `id`, `name`, `description`, `effects`, `hidden`, `createdAt`, `updatedAt`.
Body: `{ name, description, effects }`.

| Field | Rule |
|-------|------|
| `name` | 1 to 60 characters |
| `description` | 0 to 500 characters |
| `effects` | 0 to 20 effects of the weekly kinds only: `growth` and `weeklyPayment` (`StatusEffect`). A status may have none: it can unlock situations and choices without a passive effect |

### Sponsors

`AdminSponsor`: `id`, `name`, `description`, `odklejka`, `effects`, `hidden`, `createdAt`,
`updatedAt`. Body: `{ name, description, odklejka, effects }`.

| Field | Rule |
|-------|------|
| `name`, `description` | as a status |
| `odklejka` | `{ from, to }`, whole numbers, 0 ≤ from ≤ to ≤ 100 |
| `effects` | 1 to 20 effects of any kind of the catalog without a duration (`SponsorEffect`); the weekly ones last as long as the sponsor |

### Effects

Checked for statuses and sponsors, and by SIT-1 for outcomes. Every number is a whole number.

| Effect | Rule |
|--------|------|
| `money`, `subscriptions`, `weeklyPayment` | `amount` not 0, at most `maxEffectAmount` either way |
| `subscriptionsPercent` | `percent` not 0, at most `maxEffectPercent` either way; `minimum` null or 0 or more |
| `odklejka` | `amount` not 0, between −100 and 100 |
| `growth` | `percent` not 0, at most `maxEffectPercent` either way |
| `equipment` | `item` one of the four items; `levels` not 0, at most `maxEquipmentLevels` either way |
| `grantStatus` | `statusId` of a status that exists and is not hidden |
| `endCareer` | no fields |

An effect that moves nothing is refused, as it is a slip. A `grantStatus` that names a status
that does not exist, or a hidden one, is a 400 `validation_failed` on `effects.N.statusId`. A
hidden status that a stored sponsor already names does not stop that sponsor from being
saved again unchanged: only an effect that is new or has another `statusId` is checked.

### Nickname phrases

`AdminNicknamePhrase`: `id`, `text`, `kind` (`beginning` or `ending`), `maskedWords`.
Body: `{ text, kind }`.

| Field | Rule |
|-------|------|
| `text` | 1 character to the longest nickname minus two (the longest nickname is an other setting, 20 by default, so 18): a nickname joins a beginning and an ending with an underscore and must fit. Letters and digits only (`\p{L}`, `\p{N}`), as the generator joins the parts with `_` |
| `kind` | `beginning` or `ending` |
| Duplicate | The same `kind` and `text`, whatever the case, is a 409 `conflict` |

`maskedWords` is the warning of `10-admin-panel.md`: the masked words the phrase holds anywhere
inside, whatever the case (the rule for nicknames, `rul-7-texts.md` rule 11). It is answered
with the list and with every write, so the panel shows the warning at the editor and in the list,
and it follows the masked words as they change. The phrase is saved all the same.

The API does not stop the removal of the last beginning or ending. Until the list has both,
the nickname call answers 503 `service_unavailable` (RUL-7, call 9); the panel may warn.

### Chat messages

`AdminChatMessage`: `id`, `text`, `odklejka`, `moment`. Body: `{ text, odklejka, moment }`.

| Field | Rule |
|-------|------|
| `text` | 1 to 200 characters, `{{gracz}}` is the only placeholder |
| `odklejka` | `{ from, to }`, 0 ≤ from ≤ to ≤ 100 |
| `moment` | `any`, `success`, `failure` or `critical` |

### Masked words

`AdminMaskedWord`: `id`, `word`, `stem`. Body: `{ word, stem }`.

| Field | Rule |
|-------|------|
| `word` | 1 to 40 characters, letters and digits only (running text is matched word by word, so an entry with a space or a dash could never match). The API turns it into lower case, so "Kabanos" is stored as "kabanos" |
| `stem` | true when the entry also covers the inflected forms |
| Duplicate | The same word is a 409 `conflict` |

## Errors of these calls

| Case | Status | `error` |
|------|--------|---------|
| No session, or it has expired | 401 | `unauthorized` |
| The first password is still in place | 403 | `password_change_required` |
| A foreign `Origin` on a call that changes something | 403 | `forbidden` |
| The item does not exist | 404 | `not_found` |
| A body that is not valid, a text rule or an effect rule broken | 400 | `validation_failed`, with `details` |
| A phrase or a masked word that is already there | 409 | `conflict` |

## Not in this task

- The change trail: nothing in the documents asks for one on content. `createdAt` and
  `updatedAt` are kept, the author is not, and adding it would be a migration. The gameplay
  settings have their own versions (ADM-4), and the ranking records who removed an entry
  (ADM-9).
- The dashboard counts and the coverage of the odklejka scale (`10-admin-panel.md`, "Panel
  screens"): they are read from this content later, with the situations (SIT-3).
- The two launch statuses and the launch content (CNT tasks).
