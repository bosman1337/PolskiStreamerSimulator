# 09 — Scope of the first version

Status: **approved**

This document only collects what the other documents settle. It adds no new rules.

## In the first version

Game:

- Entry modal with the 18+ warning and the streamer-friendly mode switch; settings.
- Character creation: nickname (typed or generated), gender, starting point.
- A 52-week career: weekly situations with choices, d20 checks modified by
  equipment, critical results, full transparency of costs and outcomes.
- Stats: four equipment levels, money, subscriptions, odklejka.
- Weekly settlement, equipment shop, bankruptcy, career-ending outcomes.
- Statuses (two at launch) and sponsors.
- Stream-window look with chat messages depending on odklejka.
- Three themes: Windows 98, Początkujący streamer (dark), Profesjonalny streamer
  (light).
- Accessibility to WCAG 2.0 AA in the game and the admin panel.
- Career summary with a component score.
- Online ranking in one table with a difficulty multiplier, nick entry without
  accounts.
- Continuing an unfinished career in the same browser.
- Buy Me a Coffee link.

Admin panel:

- Superadmin and admin accounts with forced first-password change.
- Editors: situations, statuses, sponsors, nickname phrases, chat messages, masked
  words.
- Ranking moderation.
- Game settings and admin accounts (superadmin only).

Infrastructure:

- React game, React admin panel, NestJS API, PostgreSQL in one repository: code in
  `source/`, helper scripts in `scripts/`, Docker files in `docker/`, workflows in
  `.github/workflows/`.
- Docker Compose on the owner's VPS, dev and production environments.
- GitHub Actions with git-flow: merge to `develop` deploys dev, merge to `main`
  deploys production.
- Quality gates: Husky pre-commit hook (tests and `lint --fix`), at least 80% test
  coverage, SonarQube Cloud on pull requests.
- Public repository under the MIT licence.

## Not in the first version

- Player accounts.
- Recurring side characters and relationships.
- A mobile app or a desktop app; offline play.
- Multiplayer.
- Languages other than Polish.
- Sound and music.
- Ads, paid content.
- Bulk import of situations.
- Achievements, challenges, sharing the result as an image.

## Content the owner writes before launch

| Content | Amount |
|---------|--------|
| Situations | At least 100, spread across the odklejka scale; more is better and the pool keeps growing after launch |
| Nickname phrases | Enough beginnings and endings for varied nicknames; suggested at least 40 of each |
| Chat messages | Suggested at least 100, covering the whole odklejka scale and all moments |
| Statuses | 2: adult-platform account, partner network, with parody names |
| Sponsors | Suggested at least 10, covering the whole odklejka scale |
| Masked words | The list for streamer-friendly mode |

## Owner's decisions still needed before launch

- Domain name.
- Contact address for the About page.
- Buy Me a Coffee address.
- Values of the default settings after playtests.

## Definition of done for the first version

- A career can be played from the entry modal to the ranking on a phone and on a
  desktop browser.
- Everything listed under "In the first version" works on production.
- The launch content above is entered through the admin panel.
- All checks in the pull-request pipeline pass.
