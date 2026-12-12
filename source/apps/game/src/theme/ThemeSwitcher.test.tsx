import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ThemeSwitcher } from './ThemeSwitcher';
import { THEME_STORAGE_KEY } from './themes';

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(cleanup);

describe('ThemeSwitcher', () => {
  it('offers the three themes by name, with the dark one chosen at first', () => {
    render(<ThemeSwitcher />);

    const group = screen.getByRole('group', { name: 'Motyw' });
    expect(group).toBeTruthy();
    const names = screen
      .getAllByRole('radio')
      .map((radio) => (radio as HTMLInputElement).labels?.[0]?.textContent);
    expect(names.map((name) => name?.trim())).toEqual([
      'Ciemny',
      'Jasny',
      'Win98',
    ]);
    expect(
      (screen.getByRole('radio', { name: 'Ciemny' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('switches the page theme and remembers the choice', () => {
    render(<ThemeSwitcher />);

    fireEvent.click(screen.getByRole('radio', { name: 'Win98' }));

    expect(document.documentElement.dataset.theme).toBe('win98');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('win98');
    expect(
      (screen.getByRole('radio', { name: 'Win98' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });

  it('shows the theme saved earlier', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'jasny');

    render(<ThemeSwitcher />);

    expect(
      (screen.getByRole('radio', { name: 'Jasny' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
  });
});
