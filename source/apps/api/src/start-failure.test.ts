import { describe, expect, it } from 'vitest';
import { ConfigError } from './config/app-config.js';
import { describeStartFailure } from './start-failure.js';

describe('describeStartFailure', () => {
  it('shows a configuration problem as its list of lines, without a stack', () => {
    const text = describeStartFailure(
      new ConfigError(['DATABASE_URL is not set']),
    );

    expect(text).toBe(
      'The configuration is not valid (1 problem):\n  - DATABASE_URL is not set',
    );
  });

  it('shows another error with its stack', () => {
    expect(describeStartFailure(new Error('port in use'))).toContain(
      'port in use',
    );
    expect(describeStartFailure(new Error('port in use'))).toContain('at ');
  });

  it('shows an error without a stack by its message', () => {
    const error = new Error('no stack');
    error.stack = undefined;

    expect(describeStartFailure(error)).toBe('no stack');
  });

  it('shows something that is not an Error as text', () => {
    expect(describeStartFailure('oops')).toBe('oops');
  });
});
