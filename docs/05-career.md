# 05 — Career

Status: **approved**

Every rule in this document was either stated by the owner or proposed during
design and then approved by the owner.

## Character creation

A career starts with a short form.

| Field | Description | State |
|-------|-------------|-------|
| Nickname | Typed by the player, or produced by a generator. The generator builds nicknames from the same list of phrases that side characters' parody nicknames come from | Decided |
| Gender | Chosen by the player | Decided |
| Difficulty level | Chosen by the player. It is a starting point: the character's background, which sets starting money, equipment and subscriptions. The rules of the game are identical on every level | Decided |

Details:

- Nickname: 3–20 characters.
- Gender selects grammatical forms in texts (see placeholders in `04-events.md`).
- Starting points and their values are listed in `03-stats-and-dice.md`.

## Side characters (decided)

A parody nickname is drawn fresh every time a situation needs one. There is no fixed
cast and no memory: nicknames are decoration, the game does not track who the player
met before or any relationship with them.

## Statuses (career unlocks)

A status is something the streamer acquires once and keeps for the rest of the
career. Holding a status unlocks further situations, or additional choices inside
other situations.

| Item | Value | State |
|------|-------|-------|
| Statuses exist and unlock situations or extra choices in other situations | Yes | Decided |
| Status at the controversial end of odklejka (near 100) | An account on an adult-content subscription platform (an OnlyFans equivalent) | Decided |
| Status at the calm end of odklejka (near 0) | Membership in a partner network, working the same way | Decided |
| Platform and network names | Parody names, like the nicknames; no real brands | Decided |
| How a status is acquired | Through a situation: when odklejka fits, a priority situation offering the status appears; the player chooses, rolls, and may refuse. A refused or failed offer returns after 8 weeks | Decided |
| Passive effect | A status may carry permanent effects from the effects catalog, e.g. a weekly payment | Decided |
| More statuses later | The mechanism is generic: admins define statuses, situations and choices can require one, outcomes can grant one | Decided |
| Default odklejka ranges of the two launch statuses | Adult platform account: offered at odklejka 70 or more. Partner network: offered at odklejka 30 or less | Decided |

## Sponsors

A sponsor is a temporary boost that shows up at random.

| Item | Value | State |
|------|-------|-------|
| Sponsors appear at random, roughly once a month | Yes | Decided |
| The sponsor matches odklejka: the higher the odklejka, the more controversial the sponsor | Yes | Decided |
| Sponsor names | Parody brands, no real ones | Decided |
| What a sponsor gives | Any effects from the effects catalog in `04-events.md`, good and bad: money, subscription growth, equipment levels, odklejka | Decided |
| Frequency | In weeks 4, 8, 12, … there is a chance of an offer (default 75%); it is not guaranteed | Decided |
| Sponsor list | Managed in the admin panel; each sponsor has an odklejka range. The offer is drawn at random from sponsors whose range contains the player's odklejka | Decided |
| Accepting | The offer is shown with its full terms; the player accepts or declines, without a roll | Decided |
| Duration | Temporary effects of a sponsor last 4 weeks (a setting) | Decided |
| One at a time | No new offer appears while a sponsor is active | Decided |

## Career summary and score

A career ends in one of three ways: the last week is completed, bankruptcy, or a
career-ending outcome. Every ending leads to the same summary and counts for the
ranking.

| Item | Value | State |
|------|-------|-------|
| Result of a career | A point score built from several components | Decided |
| Components | Subscriptions, money, equipment levels, weeks survived | Decided |
| Formula | Subscriptions × 10, plus money if positive (1 point per zł), plus 500 for every equipment level above 1, plus 100 for every week survived. The four weights are settings | Decided |
| Weeks survived | The weeks whose settlement ran: 52 for a completed career, 11 for a career that ended at an outcome in week 12, 12 for bankruptcy in the settlement of week 12 | Decided (2026-12-12) |
| Difficulty multiplier | The sum is multiplied by a constant that depends on the starting point: hardest ×2, medium ×1.4, easiest ×1 by default. The multipliers are settings the superadmin can change | Decided |
| Example | 600 subscriptions, 3 000 zł, equipment at 3/3/2/2, full 52 weeks: 6 000 + 3 000 + 3 000 + 5 200 = 17 200. On the medium starting point: 17 200 × 1.4 = 24 080 points | — |
| Rounding | The final score is rounded down to a whole number | Decided |
| Presentation | The summary lists each component and its points on a separate line, so the player sees where the score came from | Decided |

## Online ranking

| Item | Value | State |
|------|-------|-------|
| Ranking | A shared online table of the best scores | Decided |
| Player accounts | None | Decided |
| Name in the ranking | At the end of a career the player types a nick, as in old arcade games | Decided |
| Tables | One table for all starting points, ordered by final score. Starting points are made comparable by the difficulty multiplier, not by separate tables. (Separate categories per starting point were considered and withdrawn by the owner.) | Decided |
| Shown per entry | Position, nick, final score, starting point | Decided |
| Default value of the nick field | Pre-filled with the nickname from character creation, editable | Decided |
| One entry per career | A career can be submitted to the ranking once; submitting is optional | Decided |
| Table size | The top 100 | Decided |
| Equal scores | The earlier entry ranks higher | Decided |
| Offensive nicks and suspicious scores | Removable by an admin (see `10-admin-panel.md`) | Decided |
| After a change of game settings | The ranking starts a new table; the old one stays as an archive (see `10-admin-panel.md`) | Decided |
