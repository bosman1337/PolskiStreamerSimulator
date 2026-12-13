# 10 — Admin panel

Status: **approved**

Every rule in this document was either stated by the owner or proposed during
design and then approved by the owner.

The admin panel is a separate React app. It is where all game content is written
and where every game value is set.

## Accounts

Players have no accounts. The admin panel is the only place with accounts.

| Item | Value | State |
|------|-------|-------|
| Roles | Superadmin and admin | Decided |
| Superadmin's first password | Provided through an environment variable | Decided |
| Admin's first password | A first password that must be replaced | Decided |
| Forced password change | Every account, superadmin included, must set a new password at first login before doing anything else | Decided |
| Number of superadmins | Exactly one, created automatically at first start from `SUPERADMIN_LOGIN` and `SUPERADMIN_INITIAL_PASSWORD` | Decided |
| Who creates admin accounts and sets their first password | The superadmin | Decided |
| Environment password after the change | No longer accepted once the superadmin has set a new one | Decided |
| Password storage | Only salted Argon2id hashes are stored, never the password itself | Decided |
| Password rules | At least 12 characters; the new password must differ from the first password | Decided |
| Login throttling | Five failed logins lock the account for 15 minutes | Decided |
| An admin forgets the password | The superadmin sets a new first password for that admin, who must change it at next login | Decided |
| The superadmin forgets the password | Starting the API once with `SUPERADMIN_RESET=true` restores the password from the environment variable and forces a change at next login | Decided |

## Functions

| Function | Who | State |
|----------|-----|-------|
| Situations: add, edit, disable | Admin | Decided |
| Nickname phrase list: manage | Admin | Decided |
| Ranking moderation: remove offensive nicks and suspicious scores | Admin | Decided |
| Masked-word list for streamer-friendly mode: manage | Admin | Decided |
| Chat messages: manage the pool of viewer messages shown in the stream chat | Admin | Decided |
| Statuses: define career unlocks (see `05-career.md`) | Admin | Decided |
| Sponsors: manage the sponsor list with odklejka ranges | Admin | Decided |
| Admin accounts: create, remove, set first password | Superadmin only | Decided |
| Game settings: every numeric value of the game | Superadmin only | Decided |

The superadmin can also do everything an admin can.

## Situation editor (decided)

The owner writes all launch situations here, so the editor is the main authoring
tool.

- One page per situation: the situation fields, then its choices, each with its
  outcomes. Fields are listed in `04-events.md`.
- Effects are picked from the effects catalog, not typed as free text.
- Threshold presets (easy, medium, hard, very hard) fill in the number; the chance
  at each equipment level is shown next to it.
- For every rolled choice the editor shows its average effect on subscriptions and
  money at equipment levels 1, 3 and 5, so the author can see whether a choice is
  worth taking or a trap.
- A live preview shows the situation exactly as the player will see it, with
  placeholders filled in.
- Placeholders are inserted from a palette (see below), not typed by hand.
- Validation before saving: at least two choices; at least one choice with no
  up-front cost and no requirements; every rolled choice has all four outcomes;
  every choice without a roll has at least one negative effect; placeholders are
  spelled correctly.
- The list of situations can be filtered by enabled state, odklejka range and
  required status, and shows how many situations are eligible at each part of the
  odklejka scale, so the author can see gaps in coverage.
- A situation can be duplicated as a starting point for a new one.

## Placeholders in the panel (decided)

| Item | Value | State |
|------|-------|-------|
| Reference page | A page in the panel that lists every placeholder, what it is replaced with, and an example. The list is the one in `04-events.md` | Decided |
| Inserting placeholders | In the situation editor and the other editors, placeholders are added through the interface (for example by dragging, or clicking, an item from a palette into the text) instead of being typed | Decided |
| How it looks in a text field | An inserted placeholder is shown as a single labelled block that cannot be half-deleted or misspelled | Decided |
| The gender form placeholder | Inserting it opens two small fields: the form for a male player and the form for a female player | Decided |
| Where placeholders work | Situation text, choice labels, outcome texts, sponsor and status descriptions. Chat messages accept only the player's nickname | Decided |
| Both ways to insert | Dragging and clicking both work, so the editor is usable with a keyboard | Decided |

## Game settings

Every numeric value of the game is a setting editable in the panel, by the
superadmin only (decided). The values in `03-stats-and-dice.md` and the score
weights in `05-career.md` are the defaults the game ships with.

| Rule | State |
|------|-------|
| No game value is hard-coded; the game reads all of them from settings | Decided |
| A career in progress keeps the settings it started with, so a change never alters a running career | Decided |
| Settings are split into gameplay settings and other settings (lists below) | Decided |
| Every change of gameplay settings creates a new settings version and records who made it and when | Decided |
| Each ranking entry remembers the gameplay settings version it was played on; after a change of gameplay settings the ranking starts a new table and the old one is kept as an archive, because scores played on different settings are not comparable. A change of other settings does not touch the ranking | Decided |

Gameplay settings (versioned): career length, bankruptcy limit, chance of an
additional situation, income per subscription, living costs, base subscription
growth and its minimum, starting odklejka, sponsor chance, interval and duration,
weeks after which a refused or failed status offer returns, equipment prices,
maximum equipment level and the roll modifier of each level, starting points
(name, money, equipment, subscriptions, score multiplier), score weights.

Other settings (not versioned): support link address, threshold presets offered in
the situation editor, ranking table size, nickname length limits, days after which
an abandoned career is deleted (one without a ranking entry that its player has not
changed for that many days, ended or not; `08-tech.md`).

Rules of the game that are not settings: one d20, critical failure on a natural 1,
critical success on a natural 20, four result tiers, four equipment items, the
odklejka scale of 0–100.

## Chat messages

| Item | Value | State |
|------|-------|-------|
| Messages depend on odklejka | Friendlier near 0, less friendly near 100 | Decided |
| How a message is tied to odklejka | Each message has an odklejka range (from–to); the chat draws only from messages whose range contains the player's current odklejka | Decided |
| Reaction to results | A message may optionally be limited to a moment: any time, after a success, after a failure, after a critical result (a critical success or a critical failure) | Decided |
| Viewer names in chat | Generated from the nickname phrase list | Decided |
| Effect on gameplay | None; chat is decoration | Decided |

## Streamer-friendly mode

A mode for people who play the game live on stream. It covers words that could get a
streamer banned on Twitch.

| Item | Value | State |
|------|-------|-------|
| The mode exists and masks words from an admin-managed list | Yes | Decided |
| Who turns it on | The player: a switch in the 18+ warning modal at entry, and the same switch in settings | Decided |
| What is masked | Every text the game shows: situations, choices, outcomes, chat, generated nicknames, sponsor and status names, and nicks typed by other players in the ranking | Decided |
| How a word is masked | First letter kept, the rest replaced with asterisks (`k****`) | Decided |
| Matching in running text | Case-insensitive, whole words | Decided |
| Matching in nicknames | A nickname is one joined token, so whole-word matching would miss a listed word inside it. In every nickname (generated, typed for a career, typed for the ranking, viewer names in chat) a listed word is matched anywhere inside, and a nickname that contains one is masked as a whole. Over-masking an innocent nickname is accepted; the mode exists to keep a streamer safe | Decided |
| Phrase editor | Warns when a nickname phrase contains a listed word | Decided |
| Polish inflection | A list entry may be marked as a stem, so it also covers inflected forms | Decided |

## Panel screens (decided)

| Screen | Content |
|--------|---------|
| Login | Login and password |
| Forced password change | Shown after the first login; nothing else is reachable until it is done |
| Dashboard | Counts of each content type, and how many enabled situations, chat messages and sponsors cover each part of the odklejka scale |
| Situations | List with filters, and the situation editor |
| Placeholder reference | The list of placeholders with examples |
| Statuses, sponsors, nickname phrases, chat messages, masked words | A list and an edit form for each |
| Ranking | Entries with their career log, removal |
| Game settings (superadmin) | All settings, and the history of versions |
| Admins (superadmin) | List, create, remove, set a new first password |

The panel is in Polish and is designed for a desktop screen.

## Ranking moderation (decided)

An admin sees all ranking entries with nick, score, components and the career log
behind the entry, and can remove an entry. Removal is recorded with the admin's
login and the time.
