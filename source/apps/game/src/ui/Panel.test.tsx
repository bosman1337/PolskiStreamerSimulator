import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { expectAccessibleInEveryTheme } from '../test/a11y';
import { Panel } from './Panel';

afterEach(cleanup);

describe('Panel', () => {
  it('is a framed div by default and keeps the extra class', () => {
    render(
      <Panel className="extra" data-testid="p">
        Treść
      </Panel>,
    );

    const panel = screen.getByTestId('p');
    expect(panel.tagName).toBe('DIV');
    expect(panel.className).toBe('pss-panel extra');
    expect(panel.textContent).toBe('Treść');
  });

  it('can be a named section of the page', () => {
    render(
      <Panel as="section" aria-label="Czat">
        Treść
      </Panel>,
    );

    expect(screen.getByRole('region', { name: 'Czat' })).toBeTruthy();
  });

  it('has no accessibility violations in any theme', async () => {
    await expectAccessibleInEveryTheme(
      <Panel as="section" aria-labelledby="t">
        <h2 id="t">Tytuł</h2>
        <p>Treść</p>
      </Panel>,
    );
  });
});
