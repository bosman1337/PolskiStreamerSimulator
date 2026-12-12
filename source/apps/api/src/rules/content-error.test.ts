import { describe, expect, it } from 'vitest';
import { ContentError } from './content-error.js';

describe('ContentError', () => {
  it('is an Error of its own, told apart by its class and its name', () => {
    const error = new ContentError('unknown placeholder {{nazwa4}}');
    expect(error).toBeInstanceOf(Error);
    expect(error).toBeInstanceOf(ContentError);
    expect(error.name).toBe('ContentError');
    expect(error.message).toBe('unknown placeholder {{nazwa4}}');
    expect(new RangeError('x')).not.toBeInstanceOf(ContentError);
    expect(new TypeError('x')).not.toBeInstanceOf(ContentError);
  });

  it('keeps the cause it was made from', () => {
    const cause = new Error('inner');
    expect(new ContentError('outer', { cause }).cause).toBe(cause);
  });
});
