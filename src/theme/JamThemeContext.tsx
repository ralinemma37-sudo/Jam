import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { COLORS_DARK, COLORS_LIGHT, type AppColors } from "@/src/theme/colors";
import { JAM, JAM_LIGHT, type JamThemeTokens } from "@/src/theme/jamTokens";

export const JAM_THEME_STORAGE_KEY = "jam_theme";

export type ThemeMode = "light" | "dark";

type JamThemeValue = {
  mode: ThemeMode;
  colors: AppColors;
  jam: JamThemeTokens;
  setMode: (m: ThemeMode) => Promise<void>;
  ready: boolean;
};

const fallback: JamThemeValue = {
  mode: "dark",
  colors: COLORS_DARK,
  jam: JAM as JamThemeTokens,
  setMode: async () => {},
  ready: false,
};

const JamThemeContext = createContext<JamThemeValue>(fallback);

export function JamThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(JAM_THEME_STORAGE_KEY);
        if (!cancelled && (raw === "light" || raw === "dark")) {
          setModeState(raw);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setMode = useCallback(async (next: ThemeMode) => {
    setModeState(next);
    await AsyncStorage.setItem(JAM_THEME_STORAGE_KEY, next);
  }, []);

  const value = useMemo<JamThemeValue>(
    () => ({
      mode,
      colors: mode === "light" ? COLORS_LIGHT : COLORS_DARK,
      jam: (mode === "light" ? JAM_LIGHT : JAM) as JamThemeTokens,
      setMode,
      ready,
    }),
    [mode, setMode, ready]
  );

  return <JamThemeContext.Provider value={value}>{children}</JamThemeContext.Provider>;
}

export function useJamTheme(): JamThemeValue {
  return useContext(JamThemeContext);
}
