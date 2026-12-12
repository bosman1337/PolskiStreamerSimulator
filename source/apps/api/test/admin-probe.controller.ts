import { Controller, Get } from '@nestjs/common';
import {
  AdminRoute,
  CurrentAdmin,
  type AuthenticatedAdmin,
  Roles,
} from '../src/admin/index.js';

/** Admin routes that exist only in the tests, to see what the guard does to a real route. */
@Controller('admin/probe')
@AdminRoute()
export class AdminProbeController {
  @Get('any')
  any(@CurrentAdmin() admin: AuthenticatedAdmin): { login: string } {
    return { login: admin.login };
  }

  @Get('superadmin')
  @Roles('superadmin')
  superadminOnly(): { ok: true } {
    return { ok: true };
  }
}
