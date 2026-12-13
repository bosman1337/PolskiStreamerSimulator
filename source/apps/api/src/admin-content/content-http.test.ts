import { describe, expect, it } from 'vitest';
import { ApiException } from '../errors/api-error.js';
import {
  ContentIdPipe,
  hasPrismaCode,
  isMissingRow,
  isUniqueViolation,
  rethrowTaken,
  sortedByText,
} from './content-http.js';
import { maskedWordsIn } from './nickname-phrases.service.js';

describe('ContentIdPipe', () => {
  const pipe = new ContentIdPipe();

  it('lets an id through, in lower case', () => {
    expect(pipe.transform('8F14E45F-CEEA-467A-9D2F-4B6D5C9A1E10')).toBe(
      '8f14e45f-ceea-467a-9d2f-4b6d5c9a1e10',
    );
  });

  it('answers a value that is not an id with a 404 not_found', () => {
    for (const value of [
      '',
      'abc',
      '123',
      '8f14e45f-ceea-467a-9d2f',
      'x'.repeat(36),
    ]) {
      try {
        pipe.transform(value);
        expect.unreachable(value);
      } catch (error) {
        expect(error).toBeInstanceOf(ApiException);
        expect((error as ApiException).getStatus()).toBe(404);
        expect((error as ApiException).code).toBe('not_found');
      }
    }
  });
});

describe('Prisma error codes', () => {
  it('tells a unique violation and a missing row apart', () => {
    expect(isUniqueViolation({ code: 'P2002' })).toBe(true);
    expect(isUniqueViolation({ code: 'P2025' })).toBe(false);
    expect(isMissingRow({ code: 'P2025' })).toBe(true);
    expect(isMissingRow(new Error('x'))).toBe(false);
    expect(hasPrismaCode(null, 'P2002')).toBe(false);
    expect(hasPrismaCode('P2002', 'P2002')).toBe(false);
  });
});

describe('rethrowTaken', () => {
  it('turns the refusal of a unique index into the 409 of the check, with its message', () => {
    expect.assertions(3);
    try {
      rethrowTaken('The name is taken.')({ code: 'P2002' });
    } catch (error) {
      expect(error).toBeInstanceOf(ApiException);
      expect((error as ApiException).getStatus()).toBe(409);
      expect((error as ApiException).message).toBe('The name is taken.');
    }
  });

  it('lets any other error through as it is', () => {
    const other = new Error('the database is gone');

    expect(() => rethrowTaken('The name is taken.')(other)).toThrow(other);
  });
});

describe('sortedByText', () => {
  it('sorts in the Polish alphabet, then by id', () => {
    const items = [
      { id: '4', text: 'Dzik' },
      { id: '2', text: 'Ćma' },
      { id: '3', text: 'Cyk' },
      { id: '1', text: 'cyk' },
      { id: '5', text: 'Żaba' },
      { id: '6', text: 'Zebra' },
    ];
    expect(
      sortedByText(items, (item) => item.text).map((item) => item.id),
    ).toEqual([
      '1', // lower case before upper case for the collator, then by id
      '3',
      '2',
      '4',
      '6',
      '5',
    ]);
  });

  it('does not change the list it is given', () => {
    const items = [
      { id: 'b', text: 'b' },
      { id: 'a', text: 'a' },
    ];
    sortedByText(items, (item) => item.text);
    expect(items[0]?.id).toBe('b');
  });
});

describe('maskedWordsIn', () => {
  it('finds a listed word anywhere inside, whatever the case', () => {
    expect(maskedWordsIn('SuperKabanos', ['kabanos', 'dzik'])).toEqual([
      'kabanos',
    ]);
    expect(maskedWordsIn('DZIKi', ['kabanos', 'dzik'])).toEqual(['dzik']);
    expect(maskedWordsIn('Wąsaty', ['kabanos'])).toEqual([]);
  });

  it('keeps the order of the list and ignores an empty entry', () => {
    expect(maskedWordsIn('abc', ['c', '', 'a'])).toEqual(['c', 'a']);
  });
});
