import { ConfigError } from './config/app-config.js';

/**
 * What the operator reads when the API does not start. A configuration problem is a list of
 * lines (and holds no value of the environment); anything else is shown with its stack.
 */
export function describeStartFailure(error: unknown): string {
  if (error instanceof ConfigError) return error.message;
  if (error instanceof Error) return error.stack ?? error.message;
  return String(error);
}
