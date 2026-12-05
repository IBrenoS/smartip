"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";
import {
  AXIS_DEFAULT_PREFERENCE,
  AXIS_DEFAULT_RESOLVED_THEME,
  AXIS_PREFERENCE_ATTRIBUTE,
  AXIS_THEME_ATTRIBUTE,
  AXIS_THEME_STORAGE_KEY,
  parseAxisThemePreference,
  resolveAxisTheme,
  type AxisResolvedTheme,
  type AxisThemePreference,
} from "@/lib/axis/theme";

export interface AxisThemeSnapshot {
  preference: AxisThemePreference;
  resolvedTheme: AxisResolvedTheme;
  systemTheme: AxisResolvedTheme;
  hydrated: boolean;
}

export interface AxisThemeContextValue extends AxisThemeSnapshot {
  setPreference: (preference: AxisThemePreference) => void;
  toggleTheme: () => void;
}

const SERVER_SNAPSHOT: AxisThemeSnapshot = Object.freeze({
  preference: AXIS_DEFAULT_PREFERENCE,
  resolvedTheme: AXIS_DEFAULT_RESOLVED_THEME,
  systemTheme: "light",
  hydrated: false,
});

const listeners = new Set<() => void>();
let cachedClientSnapshot: AxisThemeSnapshot | null = null;
let sessionPreference: AxisThemePreference | null = null;

function readSystemDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function readStoredPreference(): AxisThemePreference {
  if (typeof window === "undefined") {
    return AXIS_DEFAULT_PREFERENCE;
  }
  try {
    return parseAxisThemePreference(window.localStorage.getItem(AXIS_THEME_STORAGE_KEY));
  } catch {
    return AXIS_DEFAULT_PREFERENCE;
  }
}

function applyThemeToDom(preference: AxisThemePreference, resolved: AxisResolvedTheme): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (root.getAttribute(AXIS_THEME_ATTRIBUTE) !== resolved) {
    root.setAttribute(AXIS_THEME_ATTRIBUTE, resolved);
  }
  if (root.getAttribute(AXIS_PREFERENCE_ATTRIBUTE) !== preference) {
    root.setAttribute(AXIS_PREFERENCE_ATTRIBUTE, preference);
  }
  if (root.style.colorScheme !== resolved) {
    root.style.colorScheme = resolved;
  }
}

function computeClientSnapshot(): AxisThemeSnapshot {
  const preference = sessionPreference ?? readStoredPreference();
  const systemDark = readSystemDark();
  const systemTheme: AxisResolvedTheme = systemDark ? "dark" : "light";
  const resolvedTheme = resolveAxisTheme(preference, systemDark);

  if (
    cachedClientSnapshot &&
    cachedClientSnapshot.preference === preference &&
    cachedClientSnapshot.resolvedTheme === resolvedTheme &&
    cachedClientSnapshot.systemTheme === systemTheme &&
    cachedClientSnapshot.hydrated
  ) {
    return cachedClientSnapshot;
  }

  cachedClientSnapshot = {
    preference,
    resolvedTheme,
    systemTheme,
    hydrated: true,
  };
  return cachedClientSnapshot;
}

function emitThemeChange(): void {
  const next = computeClientSnapshot();
  applyThemeToDom(next.preference, next.resolvedTheme);
  for (const listener of listeners) {
    listener();
  }
}

function subscribeThemeStore(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }

  const mediaQuery =
    typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;
  const handleMediaChange = () => emitThemeChange();
  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === AXIS_THEME_STORAGE_KEY) {
      sessionPreference = null;
      emitThemeChange();
    }
  };

  mediaQuery?.addEventListener?.("change", handleMediaChange);
  window.addEventListener("storage", handleStorage);

  return () => {
    listeners.delete(listener);
    mediaQuery?.removeEventListener?.("change", handleMediaChange);
    window.removeEventListener("storage", handleStorage);
  };
}

function getClientSnapshot(): AxisThemeSnapshot {
  return computeClientSnapshot();
}

function getServerSnapshot(): AxisThemeSnapshot {
  return SERVER_SNAPSHOT;
}

const AxisThemeContext = createContext<AxisThemeContextValue | null>(null);

export function AxisThemeProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(subscribeThemeStore, getClientSnapshot, getServerSnapshot);

  useEffect(() => {
    applyThemeToDom(snapshot.preference, snapshot.resolvedTheme);
  }, [snapshot.preference, snapshot.resolvedTheme]);

  const setPreference = useCallback((nextPreference: AxisThemePreference) => {
    sessionPreference = nextPreference;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(AXIS_THEME_STORAGE_KEY, nextPreference);
      } catch {
        // Ignora indisponibilidade de storage em ambientes restritos mantendo tema em memória
      }
    }
    const systemDark = readSystemDark();
    const resolved = resolveAxisTheme(nextPreference, systemDark);
    cachedClientSnapshot = {
      preference: nextPreference,
      resolvedTheme: resolved,
      systemTheme: systemDark ? "dark" : "light",
      hydrated: true,
    };
    applyThemeToDom(nextPreference, resolved);
    for (const listener of listeners) {
      listener();
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const current = computeClientSnapshot();
    const next: AxisResolvedTheme = current.resolvedTheme === "dark" ? "light" : "dark";
    setPreference(next);
  }, [setPreference]);

  const value = useMemo<AxisThemeContextValue>(
    () => ({
      ...snapshot,
      setPreference,
      toggleTheme,
    }),
    [snapshot, setPreference, toggleTheme],
  );

  return <AxisThemeContext.Provider value={value}>{children}</AxisThemeContext.Provider>;
}

export function useAxisTheme(): AxisThemeContextValue {
  const context = useContext(AxisThemeContext);
  if (!context) {
    throw new Error("useAxisTheme deve ser utilizado dentro de AxisThemeProvider.");
  }
  return context;
}
