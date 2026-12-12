import { describe, expect, it } from 'vitest';
import { waitText } from './text';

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
