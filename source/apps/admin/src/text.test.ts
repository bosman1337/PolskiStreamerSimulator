import { describe, expect, it } from 'vitest';
import { plural, waitText } from './text';

describe('waitText', () => {
  it.each([
    [undefined, 'za chwilę'],
    [30, 'za minutę'],
    [60, 'za minutę'],
    [61, 'za 2 minuty'],
    [300, 'za 5 minut'],
    [900, 'za 15 minut'],
    [1320, 'za 22 minuty'],
    [720, 'za 12 minut'],
  ])('writes %s seconds as "%s"', (seconds, expected) => {
    expect(waitText(seconds)).toBe(expected);
  });
});

describe('plural', () => {
  it('picks the Polish form', () => {
    const word = (n: number) => plural(n, 'poziom', 'poziomy', 'poziomów');
    expect(word(1)).toBe('poziom');
    expect(word(-1)).toBe('poziom');
    expect(word(2)).toBe('poziomy');
    expect(word(5)).toBe('poziomów');
    expect(word(12)).toBe('poziomów');
    expect(word(22)).toBe('poziomy');
    expect(word(0)).toBe('poziomów');
  });
});
