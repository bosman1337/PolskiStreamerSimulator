import { describe, expect, it } from 'vitest';
import { HEALTH_PATH, isHealthResponse } from './health.js';

describe('HEALTH_PATH', () => {
  it('is the public health check route', () => {
    expect(HEALTH_PATH).toBe('/api/health');
  });
});

describe('isHealthResponse', () => {
  it('accepts a well-formed response', () => {
    expect(isHealthResponse({ status: 'ok', version: '1.2.3' })).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'ok'],
    ['an array', []],
    ['an empty object', {}],
    ['a wrong status', { status: 'down', version: '1.0.0' }],
    ['a missing version', { status: 'ok' }],
    ['a non-string version', { status: 'ok', version: 1 }],
    ['an empty version', { status: 'ok', version: '' }],
  ])('rejects %s', (_name, value) => {
    expect(isHealthResponse(value)).toBe(false);
  });
});
