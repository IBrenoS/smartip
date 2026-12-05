/**
 * Axis Design System — Theme Resolution & SSR Flash-Prevention Helpers
 */

export type AxisThemePreference = "light" | "dark" | "system";
export type AxisResolvedTheme = "light" | "dark";

export const AXIS_THEME_STORAGE_KEY = "smarttrip-axis-theme";
export const AXIS_THEME_ATTRIBUTE = "data-axis-theme";
export const AXIS_PREFERENCE_ATTRIBUTE = "data-axis-preference";
export const AXIS_DEFAULT_PREFERENCE: AxisThemePreference = "system";
export const AXIS_DEFAULT_RESOLVED_THEME: AxisResolvedTheme = "light";

export function isAxisThemePreference(value: unknown): value is AxisThemePreference {
  return value === "light" || value === "dark" || value === "system";
}

export function parseAxisThemePreference(value: string | null | undefined): AxisThemePreference {
  return isAxisThemePreference(value) ? value : AXIS_DEFAULT_PREFERENCE;
}

export function resolveAxisTheme(
  preference: AxisThemePreference,
  systemPrefersDark: boolean,
): AxisResolvedTheme {
  if (preference === "light") return "light";
  if (preference === "dark") return "dark";
  return systemPrefersDark ? "dark" : "light";
}

/**
 * Script síncrono executado no <head> antes da primeira pintura para evitar FOUC
 * (flash de tema incorreto) mantendo SSR compatível com Next.js 16.
 */
export function getAxisThemeInitScript(): string {
  return `(function(){var raw=null;try{raw=window.localStorage.getItem(${JSON.stringify(AXIS_THEME_STORAGE_KEY)});}catch(e){}var pref=(raw==="light"||raw==="dark"||raw==="system")?raw:"system";var dark=false;try{dark=window.matchMedia("(prefers-color-scheme: dark)").matches;}catch(e){}var resolved=pref==="light"?"light":pref==="dark"?"dark":(dark?"dark":"light");var root=document.documentElement;root.setAttribute(${JSON.stringify(AXIS_THEME_ATTRIBUTE)},resolved);root.setAttribute(${JSON.stringify(AXIS_PREFERENCE_ATTRIBUTE)},pref);root.style.colorScheme=resolved;})();`;
}
