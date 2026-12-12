import type { LoggerService } from '@nestjs/common';

/** One line per finished HTTP request. Nothing from the request itself but what is listed. */
export interface AccessLogEntry {
  method: string;
  /** The route pattern that matched, for example `/api/careers/current`; `unmatched` when none did. */
  route: string;
  status: number;
  durationMs: number;
  /** The address of the caller (behind the proxy: the real visitor, see TRUST_PROXY). */
  ip: string | undefined;
  requestId: string;
}

type Level = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

/** A user and password in a URL (a database connection string) are never written. */
const URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]*@/gi;

export function redact(text: string): string {
  return text.replace(URL_CREDENTIALS, '$1***@');
}

/** The "at ..." lines of a stack, without the message line that comes first. */
function frames(stack: string | undefined): string | undefined {
  return stack
    ?.split('\n')
    .filter((line) => line.trimStart().startsWith('at '))
    .join('\n');
}

function isStack(text: string): boolean {
  return /\n\s+at /.test(text);
}

/**
 * Writes one JSON object per line to the standard output, which Docker collects. The API
 * logs no personal data beyond the IP address of a caller (docs/08-tech.md): no bodies,
 * headers, cookies, tokens or query strings reach this class, and a URL with credentials
 * in a message is cut down to `scheme://***@`.
 */
export class JsonLogger implements LoggerService {
  constructor(
    private readonly output: (line: string) => void = (line) =>
      process.stdout.write(line),
    private readonly now: () => Date = () => new Date(),
  ) {}

  log(message: unknown, ...optionalParams: unknown[]): void {
    this.message('info', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.message('warn', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.message('error', message, optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.message('fatal', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.message('debug', message, optionalParams);
  }

  /** The access log line of one request. */
  request(entry: AccessLogEntry): void {
    this.write(
      'info',
      'http',
      'request',
      entry as unknown as Record<string, unknown>,
    );
  }

  private message(level: Level, message: unknown, params: unknown[]): void {
    // Nest passes the context last; an error also passes its stack before the context.
    const strings = params.filter(
      (param): param is string => typeof param === 'string',
    );
    // An Error is logged by its name and its stack frames, never by its message: the message
    // of a library or database error can hold values of the request.
    const stack =
      message instanceof Error ? frames(message.stack) : strings.find(isStack);
    const context = strings.filter((text) => !isStack(text)).at(-1);
    const text =
      message instanceof Error
        ? message.name
        : typeof message === 'string'
          ? message
          : JSON.stringify(message);
    this.write(level, context, text, stack === undefined ? {} : { stack });
  }

  private write(
    level: Level,
    context: string | undefined,
    message: string,
    fields: Record<string, unknown>,
  ): void {
    const line = JSON.stringify({
      time: this.now().toISOString(),
      level,
      ...(context === undefined ? {} : { context }),
      msg: message,
      ...fields,
    });
    this.output(`${redact(line)}\n`);
  }
}
