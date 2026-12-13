import { describe, expect, it } from 'vitest';
import {
  formatMoney,
  formatNumber,
  formatPercent,
  plural,
  signed,
  signedMoney,
  weeksText,
} from './format';

describe('format', () => {
  it('groups thousands with a no-break space and writes the real minus', () => {
    expect(formatNumber(1850)).toBe('1\u00a0850');
    expect(formatNumber(1234567)).toBe('1\u00a0234\u00a0567');
    expect(formatNumber(320)).toBe('320');
    expect(formatNumber(-1500)).toBe('\u22121\u00a0500');
    expect(formatMoney(1850)).toBe('1\u00a0850 zł');
  });

  it('signs a change, and leaves zero without a sign', () => {
    expect(signed(14)).toBe('+14');
    expect(signed(-5)).toBe('\u22125');
    expect(signed(0)).toBe('0');
    expect(signedMoney(300)).toBe('+300 zł');
    expect(signedMoney(-1200)).toBe('\u22121\u00a0200 zł');
  });

  it('writes Polish plurals', () => {
    const word = (n: number) => plural(n, 'tydzień', 'tygodnie', 'tygodni');
    expect(word(1)).toBe('tydzień');
    expect(word(2)).toBe('tygodnie');
    expect(word(4)).toBe('tygodnie');
    expect(word(5)).toBe('tygodni');
    expect(word(12)).toBe('tygodni');
    expect(word(14)).toBe('tygodni');
    expect(word(22)).toBe('tygodnie');
    expect(word(0)).toBe('tygodni');
    expect(weeksText(2)).toBe('2 tygodnie');
  });
});

describe('formatPercent', () => {
  it('writes the decimal comma', () => {
    expect(formatPercent(2)).toBe('2');
    expect(formatPercent(2.5)).toBe('2,5');
  });
});
