import { describe, expect, it } from 'vitest';
import { JsonLogger, redact } from './json-logger.js';

function capture() {
  const lines: string[] = [];
  const logger = new JsonLogger(
    (line) => lines.push(line),
    () => new Date('2026-12-12T10:00:00.000Z'),
  );
  const entries = () =>
    lines.map((line) => {
      expect(line.endsWith('\n')).toBe(true);
      return JSON.parse(line) as Record<string, unknown>;
    });
  return { logger, lines, entries };
}

describe('JsonLogger', () => {
  it('writes one JSON object per line, with the time, the level and the context', () => {
    const { logger, entries } = capture();

    logger.log('Nest application successfully started', 'NestApplication');
    logger.warn('careful', 'Http');

    expect(entries()).toEqual([
      {
        time: '2026-12-12T10:00:00.000Z',
        level: 'info',
        context: 'NestApplication',
        msg: 'Nest application successfully started',
      },
      {
        time: '2026-12-12T10:00:00.000Z',
        level: 'warn',
        context: 'Http',
        msg: 'careful',
      },
    ]);
  });

  it('writes a message without a context', () => {
    const { logger, entries } = capture();

    logger.log('hello');

    expect(entries()).toEqual([
      { time: '2026-12-12T10:00:00.000Z', level: 'info', msg: 'hello' },
    ]);
  });

  it('puts the stack of an error in its own field, and the context apart from it', () => {
    const { logger, entries } = capture();

    logger.error('it failed', 'Error: x\n    at here (file.ts:1:1)', 'Http');

    expect(entries()).toEqual([
      {
        time: '2026-12-12T10:00:00.000Z',
        level: 'error',
        context: 'Http',
        msg: 'it failed',
        stack: 'Error: x\n    at here (file.ts:1:1)',
      },
    ]);
  });

  it('logs an Error object with its stack', () => {
    const { logger, entries } = capture();

    logger.error(new Error('boom'));

    const [entry] = entries();
    expect(entry?.msg).toBe('Error');
    expect(JSON.stringify(entry)).not.toContain('boom');
    expect(String(entry?.stack)).toContain('at ');
  });

  it('logs an object as JSON text', () => {
    const { logger, entries } = capture();

    logger.log({ route: '/api/health' });

    expect(entries()[0]?.msg).toBe('{"route":"/api/health"}');
  });

  it('writes the levels error, fatal and debug too', () => {
    const { logger, entries } = capture();

    logger.error('e');
    logger.fatal('f');
    logger.debug('d');

    expect(entries().map((entry) => entry.level)).toEqual([
      'error',
      'fatal',
      'debug',
    ]);
  });

  it('writes the access log of a request with exactly the fields of the entry', () => {
    const { logger, entries } = capture();

    logger.request({
      method: 'GET',
      route: '/api/health',
      status: 200,
      durationMs: 3,
      ip: '203.0.113.9',
      requestId: 'id-1',
    });

    expect(entries()).toEqual([
      {
        time: '2026-12-12T10:00:00.000Z',
        level: 'info',
        context: 'http',
        msg: 'request',
        method: 'GET',
        route: '/api/health',
        status: 200,
        durationMs: 3,
        ip: '203.0.113.9',
        requestId: 'id-1',
      },
    ]);
  });

  it('does not write the password of a connection string, in any field', () => {
    const { logger, lines } = capture();

    logger.error(
      'connect postgresql://pss:SECRETPASSWORD@db:5432/pss failed',
      'x',
    );
    logger.log('ok', 'postgres://user:SECRETPASSWORD@host/db');
    logger.error(new Error('mysql://root:SECRETPASSWORD@h/d'));

    expect(lines.join('')).not.toContain('SECRETPASSWORD');
    expect(lines.join('')).toContain('postgresql://***@db:5432/pss');
  });
});

describe('redact', () => {
  it('cuts the credentials of a URL', () => {
    expect(redact('see https://u:p@example.pl/x')).toBe(
      'see https://***@example.pl/x',
    );
    expect(redact('a postgresql://pss:p%40ss@db:5432/pss b')).toBe(
      'a postgresql://***@db:5432/pss b',
    );
  });

  it('leaves a URL without credentials, and an address in running text, alone', () => {
    expect(redact('see https://example.pl/a@b and me@example.pl')).toBe(
      'see https://example.pl/a@b and me@example.pl',
    );
  });
});
