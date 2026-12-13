import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { OdklejkaMeter } from './OdklejkaMeter';
import { Stat, StatList } from './Stat';

afterEach(cleanup);

describe('Stat', () => {
  it('shows a label with its value in a description list', () => {
    const { container } = render(
      <StatList>
        <Stat label="Kasa" value="1 850 zł" />
        <Stat label="Subskrypcje" value={320} wide />
      </StatList>,
    );

    const terms = [...container.querySelectorAll('dt')].map(
      (dt) => dt.textContent,
    );
    const values = [...container.querySelectorAll('dd')].map(
      (dd) => dd.textContent,
    );
    expect(terms).toEqual(['Kasa', 'Subskrypcje']);
    expect(values).toEqual(['1 850 zł', '320']);
    expect(container.querySelectorAll('.pss-stat--wide')).toHaveLength(1);
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(
      <StatList>
        <Stat label="Kasa" value="1 850 zł" />
        <Stat label="Subskrypcje" value={320} />
        <OdklejkaMeter value={35} />
      </StatList>,
    );
  });
});

describe('OdklejkaMeter', () => {
  function meter(value: number) {
    const { container } = render(
      <StatList>
        <OdklejkaMeter value={value} />
      </StatList>,
    );
    const marker = container.querySelector<HTMLElement>('.pss-meter span');
    return {
      label: container.querySelector('dt')?.textContent,
      left: marker?.style.left,
      container,
    };
  }

  it('writes the number in the label and puts the marker at that place', () => {
    const { label, left } = meter(35);

    expect(label).toBe('Odklejka: 35 na 100');
    expect(left).toBe('35%');
  });

  it('keeps an out of range value on the scale', () => {
    expect(meter(150)).toMatchObject({
      label: 'Odklejka: 100 na 100',
      left: '100%',
    });
    cleanup();
    expect(meter(-5)).toMatchObject({
      label: 'Odklejka: 0 na 100',
      left: '0%',
    });
  });

  it('hides the picture from assistive technology, the label says it all', () => {
    const { container } = meter(70);

    const term = screen.getByText('Odklejka: 70 na 100');
    expect(term).toBeTruthy();
    expect(
      [...container.querySelectorAll('dd > div')].every(
        (picture) => picture.getAttribute('aria-hidden') === 'true',
      ),
    ).toBe(true);
    expect(
      within(container)
        .queryByText('spokojny')
        ?.parentElement?.getAttribute('aria-hidden'),
    ).toBe('true');
  });
});
