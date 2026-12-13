import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { Equipment } from './Equipment';

afterEach(cleanup);

const ITEMS = [
  { name: 'Mikrofon', level: 2 },
  { name: 'Kamera', level: 1 },
  { name: 'Komputer', level: 5 },
  { name: 'Monitor', level: 1 },
];

describe('Equipment', () => {
  it('lists every item with its level, spoken in full', () => {
    render(<Equipment items={ITEMS} max={5} />);

    const list = screen.getByRole('list', { name: 'Sprzęt' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual([
      'Mikrofon poziom 2 z 5',
      'Kamera poziom 1 z 5',
      'Komputer poziom 5 z 5',
      'Monitor poziom 1 z 5',
    ]);
  });

  it('draws one pip per level and fills the ones reached', () => {
    const { container } = render(<Equipment items={ITEMS} max={5} />);

    const rows = [...container.querySelectorAll('.pss-pips')].map((pips) => ({
      all: pips.querySelectorAll('i').length,
      on: pips.querySelectorAll('i.on').length,
      hidden: pips.getAttribute('aria-hidden'),
    }));
    expect(rows).toEqual([
      { all: 5, on: 2, hidden: 'true' },
      { all: 5, on: 1, hidden: 'true' },
      { all: 5, on: 5, hidden: 'true' },
      { all: 5, on: 1, hidden: 'true' },
    ]);
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(<Equipment items={ITEMS} max={5} />);
  });
});
