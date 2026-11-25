import { describe, expect, it } from "vitest";
import { preferenceKeys, readCulture, readPreference, readTheme, writePreference } from "./preferences.ts";
import type { PreferenceStore } from "./preferences.ts";

function memoryStore(): PreferenceStore & { readonly data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

const blocked: PreferenceStore = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("preferences", () => {
  it("writes, reads and removes a value", () => {
    const store = memoryStore();
    writePreference(store, "k", "v");
    expect(readPreference(store, "k")).toBe("v");
    writePreference(store, "k", undefined);
    expect(readPreference(store, "k")).toBeUndefined();
  });

  it("works without a store or with one that throws", () => {
    expect(readPreference(undefined, "k")).toBeUndefined();
    expect(readPreference(blocked, "k")).toBeUndefined();
    expect(() => {
      writePreference(blocked, "k", "v");
      writePreference(undefined, "k", "v");
    }).not.toThrow();
  });

  it("accepts only the themes it knows and falls back to the system theme", () => {
    const store = memoryStore();
    expect(readTheme(store)).toBe("system");
    writePreference(store, preferenceKeys.theme, "dark");
    expect(readTheme(store)).toBe("dark");
    writePreference(store, preferenceKeys.theme, "purple");
    expect(readTheme(store)).toBe("system");
  });

  it("prefers the saved culture, then the language of the browser, then English", () => {
    const store = memoryStore();
    expect(readCulture(store, ["fr-FR", "cs-CZ"])).toBe("cs");
    expect(readCulture(store, ["de"])).toBe("en");
    writePreference(store, preferenceKeys.culture, "en");
    expect(readCulture(store, ["cs-CZ"])).toBe("en");
    writePreference(store, preferenceKeys.culture, "xx");
    expect(readCulture(store, ["cs"])).toBe("cs");
  });
});
