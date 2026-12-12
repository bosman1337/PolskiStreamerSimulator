import { describe, expect, it } from 'vitest';
import { bootstrap } from './bootstrap.js';
import { ConfigError } from './config/app-config.js';

describe('bootstrap', () => {
  it('does not start with an invalid configuration, and says what is wrong', async () => {
    const failure = await bootstrap(0, { logger: false }, { PORT: 'x' }).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ConfigError);
    expect((failure as ConfigError).problems).toEqual([
      'DATABASE_URL is not set',
      'PORT must be a whole number from 0 to 65535',
    ]);
  });
});
