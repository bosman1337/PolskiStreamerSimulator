import { SetMetadata } from '@nestjs/common';

export const SKIP_RATE_LIMIT = 'pss:skip-rate-limit';
export const RATE_LIMIT_RULE = 'pss:rate-limit-rule';

/** Not counted at all. For the health check: Compose and the deploy workflow call it often. */
export const SkipRateLimit = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SKIP_RATE_LIMIT, true);

/**
 * A rule of its own for a route (for example a stricter one for the admin login), counted
 * apart from the general limit. The route is limited by this rule only.
 */
export const RateLimit = (rule: {
  max: number;
  windowSeconds: number;
}): MethodDecorator & ClassDecorator => SetMetadata(RATE_LIMIT_RULE, rule);
