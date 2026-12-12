import type { PipeTransform } from '@nestjs/common';
import type { ZodType, z } from 'zod';
import type { ApiErrorDetail } from '@pss/shared';
import { ValidationException } from '../errors/api-error.js';

/**
 * The message of an issue goes to the client as it is. The messages Zod makes itself never
 * repeat the input; a custom message (`.refine`, `.min(3, { message })`) must not either, since
 * the request may hold personal data.
 */
/** A message is cut here, so a long text from a schema cannot fill a response. */
const MAX_MESSAGE_LENGTH = 200;

/** Checks a value against a schema; throws a ValidationException (400, `validation_failed`). */
export function validate<T extends ZodType>(
  schema: T,
  value: unknown,
): z.output<T> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const details: ApiErrorDetail[] = result.error.issues.map((issue) => ({
    path: issue.path.map(String).join('.'),
    message: issue.message.slice(0, MAX_MESSAGE_LENGTH),
  }));
  throw new ValidationException(details);
}

/**
 * Validates one argument of a route: `@Body(new ZodValidationPipe(schema)) body`, also for
 * `@Query` and `@Param`. The handler gets the parsed value (defaults applied, a schema made
 * with `.strict()` refuses keys it does not know), never the raw one.
 */
export class ZodValidationPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.output<T> {
    return validate(this.schema, value);
  }
}
