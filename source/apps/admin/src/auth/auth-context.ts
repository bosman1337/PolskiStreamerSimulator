import { createContext } from 'react';
import type {
  AdminChangePasswordRequest,
  AdminLoginRequest,
  AdminSession,
  ApiCallOptions,
  ApiResult,
} from '@pss/shared';

/**
 * Where the panel stands with the session (docs/14-admin-auth.md):
 * checking when it opens, then either nobody is signed in (`expired` when a call
 * found the session gone) or somebody is.
 */
export type AuthState =
  | { kind: 'checking' }
  | { kind: 'anonymous'; expired: boolean }
  | { kind: 'signedIn'; session: AdminSession };

export interface AuthContextValue {
  state: AuthState;
  login(request: AdminLoginRequest): Promise<ApiResult<AdminSession>>;
  logout(): Promise<void>;
  changePassword(
    request: AdminChangePasswordRequest,
  ): Promise<ApiResult<AdminSession>>;
  /**
   * Every admin call of the panel goes through here: an answer of 401 sends the
   * panel to the login ("the session expired") and `password_change_required`
   * to the change screen, whichever screen made the call.
   */
  call<T>(path: string, options?: ApiCallOptions): Promise<ApiResult<T>>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
