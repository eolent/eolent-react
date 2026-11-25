import type { ThemeMode } from "@eolent/ui";

/** The part of the Web Storage interface the preferences need, so a test passes a fake and a browser passes `localStorage`. */
export interface PreferenceStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const preferenceKeys = {
  token: "eolent.erp.token",
  culture: "eolent.erp.culture",
  theme: "eolent.erp.theme",
} as const;

export const cultures = ["en", "cs"] as const;
export type Culture = (typeof cultures)[number];

const themes: readonly ThemeMode[] = ["light", "dark", "system"];

/** Reads a value; a store that is missing, blocked or throws (a private window, blocked site data) answers `undefined`, and the application then works without it. */
export function readPreference(store: PreferenceStore | undefined, key: string): string | undefined {
  try {
    return store?.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Writes a value, or removes it for `undefined`; a store that refuses is ignored. */
export function writePreference(
  store: PreferenceStore | undefined,
  key: string,
  value: string | undefined,
): void {
  try {
    if (value === undefined) {
      store?.removeItem(key);
    } else {
      store?.setItem(key, value);
    }
  } catch {
    // The preference is a convenience: without storage it lasts until the page is reloaded.
  }
}

export function readTheme(store: PreferenceStore | undefined): ThemeMode {
  const value = readPreference(store, preferenceKeys.theme);
  return themes.find((theme) => theme === value) ?? "system";
}

/** The saved culture, else the first language of the browser when the application has it, else English. */
export function readCulture(
  store: PreferenceStore | undefined,
  browserLanguages: readonly string[],
): Culture {
  const saved = readPreference(store, preferenceKeys.culture);
  const fromSaved = cultures.find((culture) => culture === saved);
  if (fromSaved !== undefined) {
    return fromSaved;
  }
  for (const language of browserLanguages) {
    const found = cultures.find((culture) => language.toLowerCase().split("-")[0] === culture);
    if (found !== undefined) {
      return found;
    }
  }
  return "en";
}

/** The storage of the browser, or `undefined` where reaching it throws. */
export function browserStore(kind: "local" | "session"): PreferenceStore | undefined {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return undefined;
  }
}
