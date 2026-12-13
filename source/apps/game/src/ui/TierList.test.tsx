import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { TierList, type TierRow } from './TierList';
import { tierMark } from './tiers';

afterEach(cleanup);

const ROWS: TierRow[] = [
  { kind: 'criticalSuccess', effect: '+30% subów, co najmniej +40' },
  { kind: 'success', effect: '+14% subów' },
  { kind: 'failure', effect: '−5% subów' },
  { kind: 'criticalFailure', effect: '−15% subów, odklejka +10' },
];

function rows(container: Element) {
  return [...container.querySelectorAll('.pss-tier')].map((row) => ({
    term: row.querySelector('dt')?.textContent,
    effect: row.querySelector('dd')?.textContent,
    className: row.querySelector('dt')?.className,
  }));
}

describe('TierList', () => {
  it('writes each tier out, with a mark of its direction', () => {
    const { container } = render(<TierList rows={ROWS} />);

    expect(rows(container)).toEqual([
      {
        term: '▲▲ Krytyczny sukces',
        effect: '+30% subów, co najmniej +40',
        className: 'pss-tier--up',
      },
      { term: '▲ Sukces', effect: '+14% subów', className: 'pss-tier--up' },
      { term: '▼ Porażka', effect: '−5% subów', className: 'pss-tier--down' },
      {
        term: '▼▼ Krytyczna porażka',
        effect: '−15% subów, odklejka +10',
        className: 'pss-tier--down',
      },
    ]);
  });

  it('shows the sure effect of a choice without a roll', () => {
    const { container } = render(
      <TierList
        rows={[
          { kind: 'certain', direction: 'down', effect: '−2% subów' },
          {
            kind: 'certain',
            direction: 'neutral',
            effect: 'nic się nie zmienia',
          },
        ]}
      />,
    );

    // The same kind twice is only for this check; real lists have one sure row.
    expect(rows(container).map((row) => row.term)).toEqual([
      '▼ Pewny skutek',
      '● Pewny skutek',
    ]);
  });

  it('hides the marks from assistive technology, the words carry the tier', () => {
    const { container } = render(<TierList rows={ROWS} />);

    for (const mark of container.querySelectorAll('dt span')) {
      expect(mark.getAttribute('aria-hidden')).toBe('true');
    }
  });

  it('marks critical tiers twice and the others once', () => {
    expect(tierMark('up', true)).toBe('▲▲');
    expect(tierMark('down', false)).toBe('▼');
    expect(tierMark('neutral', true)).toBe('●');
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(<TierList rows={ROWS} />);
  });
});
