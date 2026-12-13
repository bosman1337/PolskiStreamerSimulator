# Accessibility checks in a real browser (`@pss/e2e`)

The component tests run axe in jsdom, which cannot measure colour contrast or see what
the browser really renders. These checks open the **built** game and the **built** panel
in Chromium (Playwright) and run axe on every screen for the rules of WCAG 2.1 A and AA,
colour contrast included. One violation fails the run, with the rule, the element and (for
contrast) the two colours and the ratio in the message.

What is checked:

| App                                                            | Screens                                                                                                                                                                                                                                      |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Game, in each of the three themes (`ciemny`, `jasny`, `win98`) | the 18+ warning, menu, new career, settings, ranking, and a career step each: situation, outcome, sponsor offer, between streams, summary                                                                                                    |
| Panel                                                          | the login, and as an admin: dashboard, situations, nickname phrases, chat messages, statuses, sponsors, masked words, variables, ranking, the page of a ranking entry, account; as the superadmin: administrators (and its dialog), settings |

There is **no API, database or network** behind it. Every `/api` call is answered by
`support/mock-api.ts` from fixtures (`support/*-fixtures.ts`, built on the plain test data
of the apps). A call with no fixture is answered 501 and fails the test, so a screen that
would show an error instead of its content cannot pass by accident. No secret is used.

## Run it on your machine

From `source/`:

```sh
pnpm install
pnpm --filter @pss/e2e exec playwright install chromium   # once; ~150 MB, kept in the user cache
pnpm --filter @pss/game --filter @pss/admin build         # the checks serve the built apps
pnpm --filter @pss/e2e test:browser
```

Playwright starts `vite preview` for the game (port 4173) and the panel (port 4174) itself,
and reuses them when they are already running. Build again after a change to an app; a
stale `dist/` is what the checks would see.

Useful while working on one screen:

```sh
pnpm --filter @pss/e2e exec playwright test tests/game.spec.ts -g "win98"
pnpm --filter @pss/e2e exec playwright show-trace test-results/<folder>/trace.zip   # after a failure
```

## In CI

The job `browser-a11y` of `.github/workflows/pull-request.yml` does the same on a pull
request: install, restore the cached browser, build the two apps, run the checks. The
screens run side by side in two workers, there are no retries (a retry would hide a flaky
check), and the traces of a failed run are kept as the artifact `playwright-traces`.

## Adding a screen

Add a test to `tests/game.spec.ts` or `tests/panel.spec.ts`: open the screen, wait for its own
content (not a fixed time), then `expectAccessible(page, 'name')` and
`expect(api.unlisted()).toEqual([])`. Fixtures for the calls it makes go next to the others.
