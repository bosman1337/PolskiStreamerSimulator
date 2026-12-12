import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ScreenTitle } from './ScreenTitle';

afterEach(cleanup);

describe('ScreenTitle', () => {
  it('is a heading the screen can be named by', () => {
    render(<ScreenTitle id="t">Ustawienia</ScreenTitle>);

    const heading = screen.getByRole('heading', { name: 'Ustawienia' });
    expect(heading.id).toBe('t');
    expect(heading.getAttribute('tabindex')).toBe('-1');
  });

  it('takes the focus when asked to', () => {
    render(
      <ScreenTitle id="t" focus>
        Ustawienia
      </ScreenTitle>,
    );

    expect(document.activeElement).toBe(screen.getByRole('heading'));
  });

  it('leaves the focus alone otherwise', () => {
    render(<ScreenTitle id="t">Ustawienia</ScreenTitle>);

    expect(document.activeElement).toBe(document.body);
  });

  it('can be kept for screen readers only', () => {
    render(
      <ScreenTitle id="t" hidden>
        Menu główne
      </ScreenTitle>,
    );

    expect(screen.getByRole('heading').className).toContain('pss-sr-only');
  });
});
