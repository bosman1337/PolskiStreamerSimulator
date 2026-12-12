import { useCallback, useState } from 'react';
import {
  applyTheme,
  readStoredTheme,
  storeTheme,
  type ThemeId,
} from './themes';

export function useTheme(): readonly [ThemeId, (theme: ThemeId) => void] {
  const [theme, setThemeState] = useState<ThemeId>(readStoredTheme);

  const setTheme = useCallback((next: ThemeId) => {
    applyTheme(next);
    storeTheme(next);
    setThemeState(next);
  }, []);

  return [theme, setTheme] as const;
}
