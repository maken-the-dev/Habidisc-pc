import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { applyNativeAppIcon } from '../constants/brand';
import { AppTheme, DEFAULT_THEME_ID, THEME_STORAGE_KEY, THEMES, ThemeId } from '../constants/themes';

interface ThemeContextValue {
  themeId: ThemeId;
  theme: AppTheme;
  setThemeId: (id: ThemeId) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeId: DEFAULT_THEME_ID,
  theme: THEMES[DEFAULT_THEME_ID],
  setThemeId: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME_ID);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then(saved => {
        if (cancelled) return;
        if (saved === 'ember' || saved === 'grove' || saved === 'alpha') {
          setThemeIdState(saved);
          applyNativeAppIcon(saved);
          return;
        }
        setThemeIdState(DEFAULT_THEME_ID);
        AsyncStorage.setItem(THEME_STORAGE_KEY, DEFAULT_THEME_ID).catch(() => {});
        applyNativeAppIcon(DEFAULT_THEME_ID);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setThemeId = useCallback((id: ThemeId) => {
    setThemeIdState(id);
    AsyncStorage.setItem(THEME_STORAGE_KEY, id).catch(() => {});
    applyNativeAppIcon(id);
  }, []);

  const value = useMemo(
    () => ({
      themeId,
      theme: THEMES[themeId],
      setThemeId,
    }),
    [themeId, setThemeId],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  return useContext(ThemeContext);
}
