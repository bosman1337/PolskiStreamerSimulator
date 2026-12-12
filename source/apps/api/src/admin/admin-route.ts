import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  UseGuards,
} from '@nestjs/common';
import { AdminAuthGuard, type AdminRequest } from './admin-auth.guard.js';
import type { AuthenticatedAdmin } from './admin-sessions.service.js';

/** Puts the route behind the admin login (docs/14-admin-auth.md). The module needs AdminModule. */
export const AdminRoute = (): MethodDecorator & ClassDecorator =>
  applyDecorators(UseGuards(AdminAuthGuard));

/** The signed-in admin, for a route that has `@AdminRoute()`. */
export const CurrentAdmin = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedAdmin => {
    const admin = context.switchToHttp().getRequest<AdminRequest>().admin;
    if (admin === undefined) {
      throw new Error('CurrentAdmin used on a route without @AdminRoute()');
    }
    return admin;
  },
);
