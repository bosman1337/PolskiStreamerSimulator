import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAREER_TOKEN_KEY,
  ENTRY_ACCEPTED_KEY,
  readCareerToken,
  readEntryAccepted,
  readStreamerMode,
  STREAMER_MODE_KEY,
  storeCareerToken,
  storeEntryAccepted,
  storeStreamerMode,
} from './storage';

beforeEach(() => window.localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('career token', () => {
  it('is kept in local storage and read back', () => {
    expect(readCareerToken()).toBeNull();

    storeCareerToken('abc123');

    expect(window.localStorage.getItem(CAREER_TOKEN_KEY)).toBe('abc123');
    expect(readCareerToken()).toBe('abc123');
  });

  it('is forgotten with null, and an empty value counts as none', () => {
    storeCareerToken('abc123');
    storeCareerToken(null);
    expect(readCareerToken()).toBeNull();

    window.localStorage.setItem(CAREER_TOKEN_KEY, '');
    expect(readCareerToken()).toBeNull();
  });
});

describe('streamer-friendly mode', () => {
  it('is off at first, kept as 1 when on and removed when off', () => {
    expect(readStreamerMode()).toBe(false);

    storeStreamerMode(true);
    expect(window.localStorage.getItem(STREAMER_MODE_KEY)).toBe('1');
    expect(readStreamerMode()).toBe(true);

    storeStreamerMode(false);
    expect(window.localStorage.getItem(STREAMER_MODE_KEY)).toBeNull();
    expect(readStreamerMode()).toBe(false);
  });
});

describe('blocked storage', () => {
  it('reads nothing and writes nothing, without an error', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });

    expect(readCareerToken()).toBeNull();
    expect(readStreamerMode()).toBe(false);
    expect(() => storeCareerToken('abc')).not.toThrow();
    expect(() => storeCareerToken(null)).not.toThrow();
    expect(() => storeStreamerMode(true)).not.toThrow();
  });
});

describe('entry warning', () => {
  it('is unanswered at first and remembered once answered', () => {
    expect(readEntryAccepted()).toBe(false);

    storeEntryAccepted();

    expect(window.localStorage.getItem(ENTRY_ACCEPTED_KEY)).toBe('1');
    expect(readEntryAccepted()).toBe(true);
  });

  it('counts as unanswered when the storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(() => storeEntryAccepted()).not.toThrow();
    expect(readEntryAccepted()).toBe(false);
  });
});
