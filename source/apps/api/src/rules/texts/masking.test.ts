import { describe, expect, it } from 'vitest';
import { MASKED } from '../../../test/text-fixtures.js';
import { holdsMaskedWord, maskNickname, maskText } from './masking.js';

describe('maskText (rul-7 table)', () => {
  it.each([
    ['Kabanos leży na stole.', 'K****** leży na stole.'],
    ['KABANOS!', 'K******!'],
    ['Kabanosy są tańsze.', 'Kabanosy są tańsze.'],
    [
      'Dzik, dzika i dzikość, ale nie odzik.',
      'D***, d**** i d******, ale nie odzik.',
    ],
    ['ŻUBR i żubr.', 'Ż*** i ż***.'],
    ['kabanos2 i kabanos', 'kabanos2 i k******'],
  ])('%s', (text, expected) => {
    expect(maskText(text, MASKED)).toBe(expected);
  });

  it('an empty list changes nothing', () => {
    expect(maskText('Kabanos', [])).toBe('Kabanos');
  });

  it('an empty entry matches nothing', () => {
    expect(
      maskText('Kabanos i dzik', [{ id: 'x', word: '', stem: true }]),
    ).toBe('Kabanos i dzik');
  });

  it('an emoji is not a letter, so it stays outside the word', () => {
    expect(maskText('dzik😀', MASKED)).toBe('d***😀');
  });

  it('counts code points: a letter outside the BMP is one character', () => {
    // U+1D49C is a letter of two UTF-16 units.
    const word = [{ id: 'x', word: '𝒜bc', stem: false }];

    expect(maskText('𝒜bc', word)).toBe('𝒜**');
  });
});

describe('maskNickname (rul-7 table)', () => {
  it.each([
    ['Wąsaty_Dzik77', 'W************'],
    ['Szalony_Kabanos', 'S**************'],
    ['Zgryźliwy_Bóbr', 'Zgryźliwy_Bóbr'],
    ['Superkabanos', 'S***********'],
    ['Odzik', 'O****'],
    ['Dzik😀', 'D****'],
  ])('%s', (nickname, expected) => {
    expect(maskNickname(nickname, MASKED)).toBe(expected);
  });

  it('holdsMaskedWord ignores case and does not need whole words', () => {
    expect(holdsMaskedWord('xxŻUBRxx', MASKED)).toBe(true);
    expect(holdsMaskedWord('Bóbr', MASKED)).toBe(false);
    expect(holdsMaskedWord('Dzik', [])).toBe(false);
  });
});
