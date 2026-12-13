import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** WCAG 2.1 A and AA, the level docs/08-tech.md asks for. Colour contrast is on by default. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

/**
 * Runs axe on the page as it is now and fails with one line per broken rule: the rule, how
 * many elements, and the first of them with what axe says about it (for contrast, the two
 * colours and the ratio).
 */
export async function expectAccessible(page: Page, screen: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(TAGS)
    .analyze();
  const lines = violations.map((violation) => {
    const first = violation.nodes[0];
    const target = first?.target.join(' ') ?? '';
    const detail = first?.any[0]?.message ?? first?.failureSummary ?? '';
    return `${violation.id} (${violation.nodes.length}): ${violation.help}; ${target}; ${detail}`;
  });
  expect(lines, `${screen}: accessibility violations`).toEqual([]);
}
