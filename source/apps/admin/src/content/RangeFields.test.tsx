import { describe, expect, it } from 'vitest';
import { parseRange, rangeToText } from './RangeFields';

describe('RangeFields', () => {
  it('starts with the whole scale, or with the range of the item', () => {
    expect(rangeToText(undefined)).toEqual({ from: '0', to: '100' });
    expect(rangeToText({ from: 10, to: 40 })).toEqual({ from: '10', to: '40' });
  });

  it('reads whole numbers in order inside the scale', () => {
    expect(parseRange({ from: '10', to: '40' })).toEqual({
      range: { from: 10, to: 40 },
    });
    expect(parseRange({ from: '50', to: '50' })).toEqual({
      range: { from: 50, to: 50 },
    });
  });

  it.each([
    [{ from: '', to: '10' }, 'Wpisz liczby całkowite w obu polach.'],
    [{ from: '1.5', to: '10' }, 'Wpisz liczby całkowite w obu polach.'],
    [{ from: 'abc', to: '10' }, 'Wpisz liczby całkowite w obu polach.'],
    [{ from: '-1', to: '10' }, 'Liczby muszą być od 0 do 100.'],
    [{ from: '0', to: '101' }, 'Liczby muszą być od 0 do 100.'],
    [{ from: '60', to: '40' }, 'Początek nie może być większy od końca.'],
  ])('says what is wrong with %j', (text, problem) => {
    expect(parseRange(text)).toEqual({ problem });
  });
});
