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

  it('takes the focus again when its id changes, as the next step does', () => {
    const { rerender } = render(
      <ScreenTitle id="a" focus>
        Sytuacja
      </ScreenTitle>,
    );
    screen.getByRole('heading').blur();

    rerender(
      <ScreenTitle id="b" focus>
        Wynik rzutu
      </ScreenTitle>,
    );

    expect(document.activeElement).toBe(screen.getByRole('heading'));
  });
});
