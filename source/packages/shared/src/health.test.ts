import { describe, expect, it } from 'vitest';
import { HEALTH_PATH, isHealthResponse } from './health.js';

describe('HEALTH_PATH', () => {
  it('is the public health check route', () => {
    expect(HEALTH_PATH).toBe('/api/health');
  });
});

describe('isHealthResponse', () => {
  it.each([
    ['a healthy API', { status: 'ok', version: '1.2.3', database: 'up' }],
    ['a failing API', { status: 'error', version: '1.2.3', database: 'down' }],
  ])('accepts %s', (_name, value) => {
    expect(isHealthResponse(value)).toBe(true);
  });

  it.each([
    ['null', null],
    ['a string', 'ok'],
    ['an array', []],
    ['an empty object', {}],
    ['a wrong status', { status: 'down', version: '1.0.0', database: 'up' }],
    ['a missing version', { status: 'ok', database: 'up' }],
    ['a non-string version', { status: 'ok', version: 1, database: 'up' }],
    ['an empty version', { status: 'ok', version: '', database: 'up' }],
    ['a missing database state', { status: 'ok', version: '1.0.0' }],
    [
      'an unknown database state',
      { status: 'ok', version: '1', database: '?' },
    ],
  ])('rejects %s', (_name, value) => {
    expect(isHealthResponse(value)).toBe(false);
  });
});
