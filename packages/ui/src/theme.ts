export type ThemeMode = "light" | "dark" | "system";

/** The mode that applies now: `system` follows the browser's colour scheme. */
export function resolveTheme(mode: ThemeMode, prefersDark: boolean): "light" | "dark" {
  return mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}

/** Puts the `dark` class on the element (usually `document.documentElement`) as the theme asks, and returns what applies. */
export function applyTheme(element: Element, mode: ThemeMode, prefersDark: boolean): "light" | "dark" {
  const resolved = resolveTheme(mode, prefersDark);
  element.classList.toggle("dark", resolved === "dark");
  return resolved;
}
