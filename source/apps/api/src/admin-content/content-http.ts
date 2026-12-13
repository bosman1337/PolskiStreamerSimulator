import { HttpStatus, type PipeTransform } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ApiException } from '../errors/api-error.js';

// The errors and small helpers every route of the content API (docs/16-admin-content.md) shares.
// The messages are for a log or a developer: the panel shows its own texts, chosen by the code.

export function notFound(): ApiException {
  return new ApiException(
    HttpStatus.NOT_FOUND,
    'not_found',
    'There is no such item.',
  );
}

export function conflict(message: string): ApiException {
  return new ApiException(HttpStatus.CONFLICT, 'conflict', message);
}

export const ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The `:id` of a route. A value that is not an id cannot name an item, so it is a 404. */
export class ContentIdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!ID.test(value)) throw notFound();
    return value.toLowerCase();
  }
}

/**
 * Every answer of the content API is private to the admin who asked: no cache keeps it. A
 * middleware, so that it comes before the guard and the refusals (401, 403) have it too.
 */
export function noStore(
  _request: Request,
  response: Response,
  next: NextFunction,
): void {
  response.setHeader('Cache-Control', 'no-store');
  next();
}

/** A Prisma error by its code, without importing the error classes of the generated client. */
export function hasPrismaCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === code
  );
}

/** The unique index refused a row. */
export const isUniqueViolation = (error: unknown): boolean =>
  hasPrismaCode(error, 'P2002');

/** An update or a delete found no row. */
export const isMissingRow = (error: unknown): boolean =>
  hasPrismaCode(error, 'P2025');

const POLISH = new Intl.Collator('pl');

/** Sorts in the Polish alphabet by `text`, then by id: the order of every list. */
export function sortedByText<Item extends { id: string }>(
  items: readonly Item[],
  text: (item: Item) => string,
): Item[] {
  return [...items].sort(
    (a, b) =>
      POLISH.compare(text(a), text(b)) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

/**
 * For a write whose name or text the unique index of the database refused although the check of
 * the service had let it by (docs/20-career-journal.md): the same 409 as the check.
 */
export function rethrowTaken(message: string): (error: unknown) => never {
  return (error) => {
    if (isUniqueViolation(error)) throw conflict(message);
    throw error;
  };
}
