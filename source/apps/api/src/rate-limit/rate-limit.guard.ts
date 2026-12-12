import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { APP_CONFIG } from '../config/config.module.js';
import type { AppConfig } from '../config/app-config.js';
import { ApiException } from '../errors/api-error.js';
import { clientKey } from './client-key.js';
import { RATE_LIMIT_RULE, SKIP_RATE_LIMIT } from './rate-limit.decorators.js';
import { RateLimiter } from './rate-limiter.js';

interface RouteRule {
  max: number;
  windowSeconds: number;
}

/**
 * Rate limiting per caller on every route (docs/08-tech.md: all public calls). The caller is
 * `request.ip`: behind the reverse proxy that is the real visitor only when TRUST_PROXY lists
 * the proxy, otherwise every visitor would share the address of the proxy and one of them
 * could lock out the rest. A caller who reaches the API directly cannot pick their address
 * with X-Forwarded-For (see parseTrustProxy).
 *
 * The answer carries `RateLimit-Limit`, `RateLimit-Remaining` and `RateLimit-Reset` (seconds),
 * and a refused call gets 429 with `Retry-After`.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly limiter: RateLimiter,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (
      this.reflector.getAllAndOverride<boolean | undefined>(
        SKIP_RATE_LIMIT,
        targets,
      ) === true
    ) {
      return true;
    }
    const own = this.reflector.getAllAndOverride<RouteRule | undefined>(
      RATE_LIMIT_RULE,
      targets,
    );
    const rule = own ?? this.config.rateLimit;
    // A route with a rule of its own is counted apart from the general limit.
    const bucket =
      own === undefined
        ? 'all'
        : `${context.getClass().name}.${context.getHandler().name}`;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();
    const decision = this.limiter.hit(`${bucket}|${clientKey(request.ip)}`, {
      max: rule.max,
      windowMs: rule.windowSeconds * 1000,
    });

    response.setHeader('RateLimit-Limit', String(decision.limit));
    response.setHeader('RateLimit-Remaining', String(decision.remaining));
    response.setHeader('RateLimit-Reset', String(decision.resetSeconds));
    if (decision.allowed) return true;

    response.setHeader('Retry-After', String(decision.resetSeconds));
    throw new ApiException(
      HttpStatus.TOO_MANY_REQUESTS,
      'too_many_requests',
      'Too many requests. Try again later.',
    );
  }
}
