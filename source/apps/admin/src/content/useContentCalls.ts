import type { AdminContentList, ApiFailure } from '@pss/shared';
import { useCallback, useRef, useState } from 'react';
import { useAuth } from '../auth/useAuth';
import { useAsync } from '../ui/useAsync';

/** The list of one kind of content, loaded when the screen opens and on `reload`. */
export function useContentList<Item>(path: string) {
  const { call } = useAuth();
  const load = useCallback(
    (signal: AbortSignal) => call<AdminContentList<Item>>(path, { signal }),
    [call, path],
  );
  return useAsync(load);
}

/**
 * The calls that write one item: add (`id` null) or replace. `save` answers with the
 * item as stored, or null when the API refused it; then `failure` holds why, until the
 * next `save`.
 */
export function useSaveItem<Input, Item>(path: string) {
  const { call } = useAuth();
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  // A second Enter or click before the state shows "saving" must not send a second POST.
  const busy = useRef(false);

  const save = useCallback(
    async (id: string | null, input: Input): Promise<Item | null> => {
      if (busy.current) return null;
      busy.current = true;
      setSaving(true);
      setFailure(null);
      const result = await call<Item>(id === null ? path : `${path}/${id}`, {
        method: id === null ? 'POST' : 'PUT',
        body: input,
      });
      busy.current = false;
      setSaving(false);
      if (!result.ok) {
        setFailure(result);
        return null;
      }
      return result.data;
    },
    [call, path],
  );

  return { save, saving, failure };
}

/**
 * A call on one item that has no body: remove or hide (DELETE), restore (POST).
 * While one runs, another is not sent: the answer is null.
 */
export function useItemAction(path: string) {
  const { call } = useAuth();
  const busy = useRef(false);
  return useCallback(
    async (id: string, action: 'delete' | 'restore') => {
      if (busy.current) return null;
      busy.current = true;
      const result = await call(
        action === 'delete' ? `${path}/${id}` : `${path}/${id}/restore`,
        { method: action === 'delete' ? 'DELETE' : 'POST' },
      );
      busy.current = false;
      return result;
    },
    [call, path],
  );
}
