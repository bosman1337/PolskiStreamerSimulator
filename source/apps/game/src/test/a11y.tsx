import { cleanup, render } from '@testing-library/react';
import axe from 'axe-core';
import type { ReactElement } from 'react';
import { expect } from 'vitest';
import { THEMES } from '../theme/themes';

/**
 * Renders the component in each of the three themes and runs the WCAG 2.0 A and
 * AA checks of axe on it (docs/08-tech.md, Testing); a violation fails the test.
 * Colour contrast needs real rendering, which jsdom does not do, so it is left
 * out here; theme/themes.contrast.test.ts checks every colour pair of every
 * theme instead.
 *
 * `ready` waits for what the check should see, when the screen first loads data.
 */
export async function expectAccessibleInEveryTheme(
  ui: ReactElement,
  ready?: () => Promise<unknown>,
) {
  for (const { id } of THEMES) {
    document.documentElement.dataset.theme = id;
    render(ui);
    await ready?.();
    const results = await axe.run(document.body, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
      rules: { 'color-contrast': { enabled: false } },
    });
    expect(
      results.violations.map(
        (violation) => `${id}: ${violation.id}: ${violation.help}`,
      ),
    ).toEqual([]);
    cleanup();
  }
}
