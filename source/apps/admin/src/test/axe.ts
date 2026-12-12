import axe from 'axe-core';
import { expect } from 'vitest';

/**
 * The WCAG 2.0 A and AA checks of axe (docs/08-tech.md, Testing). Colour contrast
 * needs real rendering, which jsdom does not do, so it is left out here.
 */
export async function expectNoA11yViolations(container: Element) {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  expect(
    results.violations.map((violation) => `${violation.id}: ${violation.help}`),
  ).toEqual([]);
}
