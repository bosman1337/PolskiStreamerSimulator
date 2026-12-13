import { describe, expect, it } from 'vitest';
import { loginProblem, normalizedLogin, passwordProblem } from './checks';

describe('loginProblem', () => {
  it.each(['ala', 'Ala.Kowalska', '  jan_k-2  ', 'a-b'])(
    'takes %s',
    (login) => {
      expect(loginProblem(login)).toBeNull();
    },
  );

  it('judges the login as the API does: trimmed and in lower case', () => {
    expect(normalizedLogin('  AlA ')).toBe('ala');
  });

  it.each([
    ['', /Wpisz login/],
    ['   ', /Wpisz login/],
    ['ab', /od 3 do 32/],
    ['a'.repeat(33), /od 3 do 32/],
    ['zażółć', /bez polskich znaków/],
    ['ala kot', /bez polskich znaków/],
    ['system', /zarezerwowany/],
    ['SYSTEM', /zarezerwowany/],
  ])('refuses %j', (login, message) => {
    expect(loginProblem(login)).toMatch(message);
  });
});

describe('passwordProblem', () => {
  it('counts the minimum in characters, not bytes', () => {
    expect(passwordProblem('ą'.repeat(12))).toBeNull();
    expect(passwordProblem('ą'.repeat(11))).toMatch(/co najmniej 12/);
    // An emoji is one character for the minimum.
    expect(passwordProblem('😀'.repeat(12))).toBeNull();
    expect(passwordProblem('😀'.repeat(11))).toMatch(/co najmniej 12/);
  });

  it('counts the maximum in UTF-16 code units, as the API and the field do', () => {
    expect(passwordProblem('x'.repeat(128))).toBeNull();
    expect(passwordProblem('x'.repeat(129))).toMatch(/najwyżej 128/);
    // 65 emoji are 65 characters but 130 code units: the API refuses them with a 400.
    expect(passwordProblem('😀'.repeat(64))).toBeNull();
    expect(passwordProblem('😀'.repeat(65))).toMatch(/najwyżej 128/);
  });
});
