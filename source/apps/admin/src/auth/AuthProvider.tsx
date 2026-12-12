import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { callApi, type AdminSession, type ApiCallOptions } from '@pss/shared';
import {
  AuthContext,
  type AuthContextValue,
  type AuthState,
} from './auth-context';

const AUTH_PATH = '/api/admin/auth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ kind: 'checking' });

  // When the panel opens, ask who is signed in. No answer is "nobody".
  useEffect(() => {
    const controller = new AbortController();
    void callApi<AdminSession>(`${AUTH_PATH}/me`, {
      signal: controller.signal,
    }).then((result) => {
      if (controller.signal.aborted) return;
      setState(
        result.ok
          ? { kind: 'signedIn', session: result.data }
          : { kind: 'anonymous', expired: false },
      );
    });
    return () => controller.abort();
  }, []);

  const call = useCallback(
    async <T,>(path: string, options?: ApiCallOptions) => {
      const result = await callApi<T>(path, options);
      if (!result.ok && result.code === 'unauthorized') {
        setState({ kind: 'anonymous', expired: true });
      } else if (!result.ok && result.code === 'password_change_required') {
        setState((current) =>
          current.kind === 'signedIn'
            ? {
                kind: 'signedIn',
                session: { ...current.session, mustChangePassword: true },
              }
            : current,
        );
      }
      return result;
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      call,
      async login(request) {
        const result = await callApi<AdminSession>(`${AUTH_PATH}/login`, {
          method: 'POST',
          body: request,
        });
        if (result.ok) setState({ kind: 'signedIn', session: result.data });
        return result;
      },
      async logout() {
        // Even when the call fails the panel lets go of the session it shows.
        await callApi(`${AUTH_PATH}/logout`, { method: 'POST' });
        setState({ kind: 'anonymous', expired: false });
      },
      async changePassword(request) {
        const result = await call<AdminSession>(
          `${AUTH_PATH}/change-password`,
          {
            method: 'POST',
            body: request,
          },
        );
        if (result.ok) setState({ kind: 'signedIn', session: result.data });
        return result;
      },
    }),
    [state, call],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
