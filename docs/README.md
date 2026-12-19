# Polski Streamer Simulator — Documentation

Satirical game about the life of a Polish streamer. The player makes decisions in
situations based on real events from the Polish streaming scene. Outcomes are
resolved as in tabletop RPGs: the player's choice, character stats and a dice roll.

Inspiration: [Polski Piłkarz Simulator 2](https://www.tetrycy.com.pl/pps2/) (genre and
feel only, not content).

## How to read these documents

Every rule is marked with its state:

- **Decided** — stated by the owner, or proposed during design and approved by the
  owner.
- **Builder's call** — left to whoever builds it.

Where a document says "the builder may refine it" (data model, API outline,
environment variable names), the outline shows the intent and the details are the
builder's.

## Document map

Documents 01-11 were approved by the owner on 2026-12-07.

| # | Document | Covers | Status |
|---|----------|--------|--------|
| 1 | [01-vision.md](01-vision.md) | What the game is, who it is for, tone, goals, non-goals | approved |
| 2 | [02-core-loop.md](02-core-loop.md) | What a playthrough looks like, week sequence, end conditions | approved |
| 3 | [03-stats-and-dice.md](03-stats-and-dice.md) | Stats, dice checks, economy, default settings | approved |
| 4 | [04-events.md](04-events.md) | Situation format, drawing, effects catalog, placeholders, writing guide | approved |
| 5 | [05-career.md](05-career.md) | Character creation, statuses, sponsors, score, ranking | approved |
| 6 | [06-real-people-and-satire.md](06-real-people-and-satire.md) | Parody names, content boundaries | approved |
| 7 | [07-ui.md](07-ui.md) | Visual direction, screens, flow, sketches, [mockups](mockups/index.html) | approved |
| 8 | [08-tech.md](08-tech.md) | Architecture, data model, API, security, hosting, CI/CD | approved |
| 9 | [09-scope.md](09-scope.md) | What is in the first version, what is not, launch content | approved |
| 10 | [10-admin-panel.md](10-admin-panel.md) | Admin accounts, panel functions, settings, streamer-friendly mode | approved |
| 11 | [11-backlog.md](11-backlog.md) | Epics, tasks and sprints | approved |
| 12 | [12-operations.md](12-operations.md) | Deploy, rollback, backups, restore, secrets | working notes |
| 13 | [13-rules.md](13-rules.md) | The rules module: conventions, and the specification of each rule (RUL-1 to RUL-7) in [rules/](rules/) | specification |
| 14 | [14-admin-auth.md](14-admin-auth.md) | Admin authentication: calls, errors, cookie, lockout, the superadmin account (ADM-1) | contract |
| 15 | [15-balance-simulation.md](15-balance-simulation.md) | The balance simulation on the rules module: how to run it, results of the defaults, decisions for the owner (RUL-8) | report |
| 16 | [16-admin-content.md](16-admin-content.md) | Admin content API: statuses, sponsors, nickname phrases, chat messages, masked words (ADM-3) | contract |
| 17 | [17-admin-settings.md](17-admin-settings.md) | Admin settings API: versions of the gameplay settings, the other settings, what is checked (ADM-4) | contract |
| 18 | [18-ranking.md](18-ranking.md) | The ranking API: submitting a career, the position, reading a table, errors (CAR-5) | contract |
| 19 | [19-chat.md](19-chat.md) | The chat of the stream: which steps show it, which messages fit, the draw, what is stored, masking, faults of the content (CAR-6) | contract |
| 20 | [20-career-journal.md](20-career-journal.md) | The author of content changes, the career journal (sponsor answers and purchases) and the unique names and phrases: one additive migration (ticket #31) | contract |
| 21 | [21-admin-situations.md](21-admin-situations.md) | Admin situations API: a situation with its choices and outcomes saved as one, what is checked, enabled and hidden, choice identity (SIT-1) | contract |
| 22 | [22-admin-accounts.md](22-admin-accounts.md) | Admin accounts API: the list, a new admin with a first password, a new first password, removal; one superadmin, races with the sign-in (ADM-2) | contract |
| 23 | [23-admin-ranking.md](23-admin-ranking.md) | Ranking moderation API: pages of entries per settings version, the career and timeline behind an entry, removal and restore, what the player sees (ADM-9) | contract |
| 24 | [24-launch-plan.md](24-launch-plan.md) | The launch plan: the restore test on production data and the checklist for version 1.0.0 (OPS-22) | plan |
