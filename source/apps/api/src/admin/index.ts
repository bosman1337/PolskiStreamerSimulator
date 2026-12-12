// What the modules of the admin routes use (docs/14-admin-auth.md, "For the next tasks").
export { AdminModule } from './admin.module.js';
export { AdminRoute, CurrentAdmin } from './admin-route.js';
export { Roles } from './admin-metadata.js';
export type { AuthenticatedAdmin } from './admin-sessions.service.js';
export { loginProblem, normalizeLogin } from './admin-login.js';
export { PasswordService } from './password.service.js';
