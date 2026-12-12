import { describe, expect, it } from 'vitest';
import { nicknameProblem } from './nickname';

describe('nicknameProblem', () => {
  it('accepts a nickname within the limits', () => {
    expect(nicknameProblem('Szalony_Kabanos', 3, 20)).toBeNull();
    expect(nicknameProblem('Ala ma kota', 3, 20)).toBeNull();
  });

  it.each(['ab', 'a'.repeat(21), ''])('refuses the length of "%s"', (value) => {
    expect(nicknameProblem(value, 3, 20)).toBe(
      'Ksywka musi mieć od 3 do 20 znaków.',
    );
  });

  it('counts a character outside the basic plane once', () => {
    // Two code points, though four UTF-16 units: too short for a minimum of 3.
    expect(nicknameProblem('😀😀', 3, 20)).not.toBeNull();
    expect(nicknameProblem('😀😀😀', 3, 20)).toBeNull();
  });

  it('measures the composed form, as the server does', () => {
    // "ą" typed as a and a combining ogonek: two code points, one letter.
    const decomposed = 'a\u0328';
    expect(nicknameProblem(decomposed + 'bc', 3, 20)).toBeNull();
    expect(nicknameProblem(decomposed + 'b', 3, 20)).not.toBeNull();
  });

  it.each([' Kabanos', 'Kabanos ', 'Ala  ma'])(
    'refuses spaces at the edges or two in a row ("%s")',
    (value) => {
      expect(nicknameProblem(value, 3, 20)).toMatch(/spacją/);
    },
  );

  it.each(['Ka\tbanos', 'Ka\u00a0banos', 'Ka\u200bbanos'])(
    'refuses a control character or a separator other than the space',
    (value) => {
      expect(nicknameProblem(value, 3, 20)).toBe(
        'Ksywka ma znak, który nie jest dozwolony.',
      );
    },
  );
});
