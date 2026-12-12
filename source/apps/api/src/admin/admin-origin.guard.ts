import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AppConfig } from '../config/app-config.js';
import { APP_CONFIG } from '../config/config.module.js';
import { forbidden } from './admin-errors.js';
import { originAllowed } from './origin-check.js';

/** The origin check alone, for the admin routes that need no session (login, logout). */
@Injectable()
export class AdminOriginGuard implements CanActivate {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (!originAllowed(request, this.config.allowedOrigins)) throw forbidden();
    return true;
  }
}
