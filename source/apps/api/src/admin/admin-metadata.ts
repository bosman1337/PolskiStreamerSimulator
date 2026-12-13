import { SetMetadata } from '@nestjs/common';
import type { AdminRole } from '@pss/shared';

export const ALLOW_PASSWORD_CHANGE_PENDING = 'pss:admin-allow-password-change';
export const ADMIN_ROLES_ALLOWED = 'pss:admin-roles';

/**
 * The route may be called while the first password is still in place. Only the calls that
 * lead out of that state have it (`me`, `change-password`).
 */
export const AllowPasswordChangePending = (): MethodDecorator &
  ClassDecorator => SetMetadata(ALLOW_PASSWORD_CHANGE_PENDING, true);

/** Only these roles may call the route; any other signed-in admin gets 403 `forbidden`. */
export const Roles = (
  ...roles: AdminRole[]
): MethodDecorator & ClassDecorator => SetMetadata(ADMIN_ROLES_ALLOWED, roles);
