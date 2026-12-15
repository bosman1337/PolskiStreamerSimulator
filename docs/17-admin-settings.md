# 17 — Admin settings API (ADM-4)

Status: **contract for the panel**. What to store is decided in
[10-admin-panel.md](10-admin-panel.md) ("Game settings"). The limits come from
[rules/rul-2-effects.md](rules/rul-2-effects.md) (rule 3) and
[rules/rul-6-score.md](rules/rul-6-score.md). The details below are the builder's call
and are marked so. The types are in `packages/shared/src/admin-settings.ts` and
`settings.ts`.

There are two kinds of settings:

| Kind | Path | What a change does |
|------|------|--------------------|
| Gameplay settings | `/api/admin/settings/gameplay` | Saves a new version and never edits one. A career plays its whole run on the version it started with. Each version has its own ranking table (`05-career.md`). |
| Other settings | `/api/admin/settings/other` | Changes the value at once. Not versioned, and the ranking is not touched. |

Every call sits behind the guard of [14-admin-auth.md](14-admin-auth.md):
- 401 `unauthorized` without a session;
- 403 `password_change_required` while the first password is in place;
- 403 `forbidden` for an admin who is not the superadmin.

Only the superadmin may change the game settings (`10-admin-panel.md`, "Roles"). The
other settings are on the same screen ("Panel screens"), so they follow the same rule.
One part is read by both roles elsewhere: the situation editor needs the threshold presets,
so `GET /api/admin/situation-editor` gives them ([21-admin-situations.md](21-admin-situations.md),
"The editor's settings"). Changing them stays the superadmin's, here.

A call that changes something is refused with 403 `forbidden` for a foreign `Origin`, as
there. Every answer has `Cache-Control: no-store`.

## Calls

| Call | Success | Body of the answer |
|------|---------|--------------------|
| `GET /api/admin/settings/gameplay` | 200 | `GameplaySettingsVersion`: the current version, the newest |
| `GET /api/admin/settings/gameplay/versions` | 200 | `GameplaySettingsVersionList`: `{ items }`, every version, the newest first |
| `POST /api/admin/settings/gameplay` | 201 | `GameplaySettingsVersion`: the new version |
| | 200 | The current version, when the settings sent are the same as its own; nothing is saved |
| `GET /api/admin/settings/other` | 200 | `AdminOtherSettings` |
| `PUT /api/admin/settings/other` | 200 | `AdminOtherSettings` as stored |

- Bodies are JSON, at most 16 kB (the limit of the whole API), with exactly the fields of
  the shared types, at every level. A field that is missing, of another type or unknown is
  a 400 `validation_failed`, as everywhere.
- The body of `POST gameplay` is `SaveGameplaySettingsRequest`: `{ basedOnVersion, settings }`.
  - `settings` is the whole `GameplaySettings`; there is no partial update.
  - The panel fills its form from `GET gameplay` and sends that `version` as
    `basedOnVersion`.
- The body of `PUT other` is the whole `OtherSettings`.

### Saving a version of the gameplay settings

Builder's call: all of it runs in one transaction, under a lock taken for saving versions.

1. The settings are checked (below). A broken rule is a 400 `validation_failed`, with one
   `details` entry per field.
2. When they are the same as the settings of the current version, the answer is 200 with
   that version, and nothing is saved.
   - A change of gameplay settings creates a version (`10-admin-panel.md`); a save
     without a change is not one.
   - A new version would also start an empty ranking table.
   - So a second click on "save" does no harm.
3. When `basedOnVersion` is not the current version, the answer is 409 `conflict`:
   another save came first. The panel loads the current version again, so a tab that is
   behind cannot undo a change it never saw.
4. Otherwise a new row of `settings_versions` holds:
   - the settings, in their checked form (texts trimmed and in NFC);
   - the superadmin's id and login;
   - the time.

   The answer is 201 with the new version.

What a new version changes, and what it leaves alone:
- No call edits or deletes a version, so versions 1 and 2 stay as they are.
- A career started before keeps its version, and its ranking entry goes to that
  version's table. A career started after the save plays on the new version.
- Restoring an older version means saving its settings again: they become a new
  version with a new number, author and time.

The version number is the id of the row:
- 1 is the defaults the game ships with, made by `system`;
- 2 is the change of living costs of 2026-12-12 (#14), also made by `system`;
- then one number per save.

Builder's note: a save that fails in the database uses up a number, so the numbers may
skip one.

The list of versions is not paged: there are few of them.

### Changing the other settings

- `PUT other` replaces all six values. There is no partial update.
- Two tabs that save: the last write wins, as for the content (`16-admin-content.md`).
- Only the values that change get the login and the time. `AdminOtherSettings` shows the
  latest change of any of them.
- A change applies at once to every call that reads the value. For example, the
  nickname limits apply to the next nickname typed or drawn, and the ranking size to the
  next read of the ranking. Nicknames stored before the change stay as they are.

## What is checked: the gameplay settings

Every number is a whole number. A name is trimmed, put into NFC and measured in code
points. It is one line, holds no control character and no invisible format character
(the joiner of emoji is allowed), and has no placeholder: the text rules of
`16-admin-content.md` with no placeholders allowed. The bounds named in capitals are in `@pss/shared`: `SUBSCRIPTIONS_MAX`,
`MONEY_MIN` and `MONEY_MAX` (RUL-2 rule 3), and `ADMIN_SETTINGS_LIMITS`.

| Field | Rule |
|-------|------|
| `careerLengthWeeks` | 1–520 (`maxWeeks`) |
| `bankruptcyLimit` | Above `MONEY_MIN`, and at most the money of every starting point (below) |
| `extraSituationChancePercent`, `sponsorChancePercent` | 0–100 |
| `incomePerSubscription`, `livingCosts` | 0–`MONEY_MAX` |
| `baseGrowthPercent` | 0–100 |
| `baseGrowthMinimum` | 0–`SUBSCRIPTIONS_MAX` |
| `startingOdklejka` | `ODKLEJKA_MIN`–`ODKLEJKA_MAX` |
| `sponsorIntervalWeeks`, `sponsorDurationWeeks`, `statusOfferRetryWeeks` | 1–520 (`maxWeeks`) |
| `equipment.maxLevel` | 1–5 (`maxEquipmentLevel`): the levels of `04-events.md`, the same as the database holds |
| `equipment.upgradePrices` | Exactly `maxLevel − 1` entries, each 0–`MONEY_MAX` |
| `equipment.rollModifiers` | Exactly `maxLevel` entries, each −20 to 20 (`maxRollModifier`) |
| `startingPoints` | 1–10 entries (`maxStartingPoints`) |
| `startingPoints.N.id` | Lower case letters, digits and `_`, starting with a letter; at most 30 characters (`idMaxLength`); unique in the version |
| `startingPoints.N.name` | 1–60 characters (`nameMaxLength`); unique in the version, ignoring case |
| `startingPoints.N.money` | Above `MONEY_MIN`, up to `MONEY_MAX`. At `MONEY_MIN` no bankruptcy limit could be above `MONEY_MIN` and at most that money (below) |
| `startingPoints.N.equipment.<item>` | 1–`equipment.maxLevel`, for each of the four items |
| `startingPoints.N.subscriptions` | 0–`SUBSCRIPTIONS_MAX` |
| `startingPoints.N.scoreMultiplierPercent` | 1–1000 (`maxScoreMultiplierPercent`) |
| `scoreWeights.subscription`, `.money`, `.equipmentLevel`, `.week` | 0 or more, and the highest possible score fits (below) |

The bounds of `ADMIN_SETTINGS_LIMITS` are far beyond the defaults. They only keep a typo
from breaking the game; they are the builder's call. The defaults pass every rule, so the
panel can save version 2 with one value changed.

### The bankruptcy limit (RUL-2 rule 3)

These are 400s with the path `bankruptcyLimit`:
- a limit at or below `MONEY_MIN`: money could never go below it;
- a limit above the money of at least one starting point: every career from that point
  would be bankrupt at its first check. This also covers a limit above `MONEY_MAX`.

The examples are in RUL-2, rule 3.

### The highest possible score (RUL-6)

`ranking_entries` stores the score, its four points and the final stats as `int4`. RUL-6
("The highest possible score") gives the largest `sum` and the largest `total` a career
can reach with these settings. When either is above 2 147 483 647, the answer is a 400
with the path `scoreWeights`. With the defaults they are 200 013 200 and 400 026 400.

## What is checked: the other settings

| Field | Rule |
|-------|------|
| `supportLink` | `null`, or an `https://` address of at most 500 characters (`supportLinkMaxLength`), trimmed. Any other scheme (`http:`, `javascript:`) is refused: the game shows the address as a link. |
| `thresholdPresets` | 0–10 entries (`maxThresholdPresets`) |
| `thresholdPresets.N.id` | As a starting point id; unique in the list |
| `thresholdPresets.N.name` | 1–60 characters; unique in the list, ignoring case |
| `thresholdPresets.N.threshold` | 1–30 (`maxThreshold`) |
| `rankingSize` | 1–1000 (`maxRankingSize`) |
| `nicknameMinLength` | 1 up to `nicknameMaxLength` |
| `nicknameMaxLength` | 3–40 (`maxNicknameLength`). 3 is the shortest nickname the generator can build: one letter, `_`, one letter. |
| `abandonedCareerDays` | 1–3650 (`maxAbandonedCareerDays`) |

The nickname limits must also fit the nickname phrases of the content. These are checked
only when a limit changes, and both are 409 `conflict`:
- A `nicknameMaxLength` that leaves a phrase longer than `nicknameMaxLength − 2`.
  - This is the rule ADM-3 checks when a phrase is saved (`16-admin-content.md`), seen
    from the other side.
  - Each phrase must fit a nickname with the shortest other part and the `_`.
- A `nicknameMinLength` above the shortest nickname the generator can build: the
  shortest beginning, `_`, the shortest ending.
  - With it, no drawn nickname is too short.
  - A nickname outside the limits is drawn again (RUL-7, `generateNickname`). If most of
    them were too short, every call that draws a nickname would fail with 503.

When there are no beginnings or no endings, these two checks have nothing to compare.

A phrase write keeps both rules from the other side (`16-admin-content.md`, "Nickname
phrases"): a phrase longer than `nicknameMaxLength − 2`, or one that would make the
shortest nickname shorter than `nicknameMinLength`, is a 400 `validation_failed` with the
path `text`. So the guarantee holds whichever side changes.

Builder's call: `PUT other` takes the lock of the phrase writes before it reads the stored
values, and every phrase write reads the limits after taking it.
- Two saves of the other settings then run one after the other, and the limits are
  checked as they end up.
- A phrase saved at the same moment as a change of the limits cannot slip past either
  check.

## Errors of these calls

| Case | Status | `error` |
|------|--------|---------|
| No session, or it has expired | 401 | `unauthorized` |
| The first password is still in place | 403 | `password_change_required` |
| An admin who is not the superadmin | 403 | `forbidden` |
| A foreign `Origin` on a call that changes something | 403 | `forbidden` |
| A body that is not valid, or a rule above broken | 400 | `validation_failed`, with `details` |
| Another version was saved after `basedOnVersion` | 409 | `conflict` |
| Nickname limits that the nickname phrases do not fit | 409 | `conflict` |

The messages never repeat a value from the request. The panel shows its own texts, chosen
by `error` and the `path` of each detail.

## Not in this task

- The panel screens: the settings form and the list of versions.
- Comparing two versions: the panel has both in the list.
- A history of the other settings: only the latest change of each value is kept. A history
  table would be a migration, and that is the owner's call.
- A database rule against editing a version, such as a trigger: it would be a migration.
  No call edits a version, and a test checks that versions 1 and 2 stay as they were.
