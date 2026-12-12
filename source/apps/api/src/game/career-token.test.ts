import { describe, expect, it } from 'vitest';
import { hashCareerToken, newCareerToken } from './career-token.js';

describe('career token', () => {
  it('is 256 random bits in base64url', () => {
    const token = newCareerToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, 'base64url')).toHaveLength(32);
  });

  it('is different every time', () => {
    const tokens = new Set(Array.from({ length: 200 }, newCareerToken));
    expect(tokens.size).toBe(200);
  });

  it('is stored as its SHA-256 in 64 hex characters, and not as itself', () => {
    const token = newCareerToken();
    const hash = hashCareerToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
    expect(hashCareerToken(token)).toBe(hash);
    expect(hashCareerToken(newCareerToken())).not.toBe(hash);
  });

  it('hashes to the known SHA-256 of a known value', () => {
    expect(hashCareerToken('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
