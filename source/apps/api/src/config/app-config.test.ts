import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './app-config.js';

const DATABASE_URL = 'postgresql://pss:SECRETPASSWORD@db:5432/pss';

function problemsOf(env: Record<string, string | undefined>): string[] {
  try {
    loadConfig(env);
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError);
    return (error as ConfigError).problems;
  }
  throw new Error('the configuration was accepted');
}

describe('loadConfig', () => {
  it('needs only DATABASE_URL and has defaults for the rest', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      production: false,
      port: 3000,
      databaseUrl: DATABASE_URL,
      trustProxy: false,
      allowedOrigins: ['http://localhost:5173', 'http://localhost:5174'],
      rateLimit: { max: 300, windowSeconds: 60 },
    });
  });

  it('reads every variable', () => {
    expect(
      loadConfig({
        NODE_ENV: 'production',
        DATABASE_URL,
        PORT: '8080',
        TRUST_PROXY: 'uniquelocal, 10.0.0.0/8',
        GAME_ORIGIN: 'https://polskistreamersimulator.pl',
        ADMIN_ORIGIN: 'https://admin.polskistreamersimulator.pl',
        RATE_LIMIT_MAX: '100',
        RATE_LIMIT_WINDOW_SECONDS: '30',
      }),
    ).toEqual({
      production: true,
      port: 8080,
      databaseUrl: DATABASE_URL,
      trustProxy: ['uniquelocal', '10.0.0.0/8'],
      allowedOrigins: [
        'https://polskistreamersimulator.pl',
        'https://admin.polskistreamersimulator.pl',
      ],
      rateLimit: { max: 100, windowSeconds: 30 },
    });
  });

  it('allows port 0 (any free port, for tests)', () => {
    expect(loadConfig({ DATABASE_URL, PORT: '0' }).port).toBe(0);
  });

  it('treats an empty variable as not set', () => {
    const config = loadConfig({
      DATABASE_URL,
      PORT: '  ',
      GAME_ORIGIN: '',
      RATE_LIMIT_MAX: '',
    });

    expect(config.port).toBe(3000);
    expect(config.rateLimit.max).toBe(300);
  });

  describe('allowed origins', () => {
    it('are the Vite dev servers outside production when none is configured', () => {
      expect(loadConfig({ DATABASE_URL }).allowedOrigins).toEqual([
        'http://localhost:5173',
        'http://localhost:5174',
      ]);
    });

    it('are none in production when none is configured: only the same origin', () => {
      expect(
        loadConfig({ DATABASE_URL, NODE_ENV: 'production' }).allowedOrigins,
      ).toEqual([]);
    });

    it('are only the configured ones, also outside production, and without repeats', () => {
      expect(
        loadConfig({
          DATABASE_URL,
          GAME_ORIGIN: 'https://a.example',
          ADMIN_ORIGIN: 'https://a.example',
        }).allowedOrigins,
      ).toEqual(['https://a.example']);
    });
  });

  describe('is refused, with every problem named at once, when', () => {
    it('DATABASE_URL is missing', () => {
      expect(problemsOf({})).toEqual(['DATABASE_URL is not set']);
    });

    it.each([
      ['is not a URL', 'not a url'],
      ['is not PostgreSQL', 'mysql://u:p@host:3306/db'],
      ['has no host', 'postgresql://u:p@/db'],
      ['has no database', 'postgresql://u:p@host:5432/'],
    ])('DATABASE_URL %s', (_name, value) => {
      expect(problemsOf({ DATABASE_URL: value })).toEqual([
        expect.stringContaining(
          'DATABASE_URL must be a PostgreSQL connection URL',
        ),
      ]);
    });

    it.each(['abc', '-1', '65536', '3000.5', '1e3', '0x10'])(
      'PORT is %s',
      (value) => {
        expect(problemsOf({ DATABASE_URL, PORT: value })).toEqual([
          'PORT must be a whole number from 0 to 65535',
        ]);
      },
    );

    it.each(['true', '2', 'everybody', '0.0.0.0/0'])(
      'TRUST_PROXY is %s',
      (value) => {
        expect(problemsOf({ DATABASE_URL, TRUST_PROXY: value })).toEqual([
          expect.stringContaining('TRUST_PROXY'),
        ]);
      },
    );

    it.each([
      'https://polskistreamersimulator.pl/',
      'https://polskistreamersimulator.pl/game',
      'polskistreamersimulator.pl',
      'ftp://polskistreamersimulator.pl',
      'https://user:pass@polskistreamersimulator.pl',
    ])('GAME_ORIGIN is %s', (value) => {
      expect(problemsOf({ DATABASE_URL, GAME_ORIGIN: value })).toEqual([
        expect.stringContaining('GAME_ORIGIN must be an origin'),
      ]);
    });

    it('ADMIN_ORIGIN is not an origin', () => {
      expect(problemsOf({ DATABASE_URL, ADMIN_ORIGIN: 'admin' })).toEqual([
        expect.stringContaining('ADMIN_ORIGIN must be an origin'),
      ]);
    });

    it.each([
      ['RATE_LIMIT_MAX', '0'],
      ['RATE_LIMIT_MAX', '100001'],
      ['RATE_LIMIT_MAX', 'many'],
      ['RATE_LIMIT_WINDOW_SECONDS', '0'],
      ['RATE_LIMIT_WINDOW_SECONDS', '3601'],
    ])('%s is %s', (name, value) => {
      expect(problemsOf({ DATABASE_URL, [name]: value })).toEqual([
        expect.stringContaining(`${name} must be a whole number`),
      ]);
    });

    it('several things are wrong: all are listed', () => {
      expect(
        problemsOf({ PORT: 'x', GAME_ORIGIN: 'y', RATE_LIMIT_MAX: '0' }),
      ).toHaveLength(4);
    });
  });

  it('never puts the value of a variable in a message', () => {
    const secret = 'postgresql://pss:SECRETPASSWORD@/';
    let message = '';
    try {
      loadConfig({
        DATABASE_URL: secret,
        PORT: 'SECRETPORT',
        GAME_ORIGIN: 'SECRETORIGIN',
        RATE_LIMIT_MAX: 'SECRETLIMIT',
      });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toContain('DATABASE_URL');
    expect(message).not.toContain('SECRET');
  });

  it('lists the problems in the message, one per line', () => {
    expect(() => loadConfig({ PORT: 'x' })).toThrowError(
      /^The configuration is not valid \(2 problems\):\n {2}- DATABASE_URL is not set\n {2}- PORT must be/,
    );
  });
});
