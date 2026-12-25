/** One language the kit and the applications built on it can show. */
export interface SupportedCulture {
  /** The BCP 47 tag, for example `pt-BR`. */
  readonly code: string;
  /** The English name. */
  readonly name: string;
  /** The name in the language itself, which the language picker shows. */
  readonly endonym: string;
}

/**
 * The languages of the Eolent hub's `spec/supported-cultures.json`, in the same order (English, the source, then the others). A language that has no messages yet is still listed: a person who picks it
 * sees English for the texts that are missing. Russian is not offered (the sanctions plan).
 */
export const supportedCultures: readonly SupportedCulture[] = [
  { code: "en", name: "English", endonym: "English" },
  { code: "cs", name: "Czech", endonym: "Čeština" },
  { code: "de", name: "German", endonym: "Deutsch" },
  { code: "es", name: "Spanish", endonym: "Español" },
  { code: "fr", name: "French", endonym: "Français" },
  { code: "it", name: "Italian", endonym: "Italiano" },
  { code: "pt-BR", name: "Portuguese (Brazil)", endonym: "Português (Brasil)" },
  { code: "pl", name: "Polish", endonym: "Polski" },
  { code: "nl", name: "Dutch", endonym: "Nederlands" },
  { code: "sk", name: "Slovak", endonym: "Slovenčina" },
  { code: "ja", name: "Japanese", endonym: "日本語" },
  { code: "zh-Hans", name: "Chinese (Simplified)", endonym: "简体中文" },
];

/** Another tag that a browser may send, and the language of the list it stands for (the hub's `negotiation.aliases`). */
const aliases: ReadonlyMap<string, string> = new Map([
  ["pt", "pt-BR"],
  ["pt-pt", "pt-BR"],
  ["zh", "zh-Hans"],
  ["zh-cn", "zh-Hans"],
  ["zh-sg", "zh-Hans"],
]);

/** Traditional Chinese is not offered yet: its speakers get English, not Simplified Chinese (the hub's `negotiation.toDefault`). */
const notOffered: readonly string[] = ["zh-hant", "zh-tw", "zh-hk", "zh-mo"];

const byLowerCode: ReadonlyMap<string, string> = new Map(
  supportedCultures.map((c) => [c.code.toLowerCase(), c.code]),
);

/**
 * The language of the list that a language tag stands for, or `undefined` when there is none. `de-AT` gives `de`, `pt` and `pt-PT` give `pt-BR`, `zh-CN` gives `zh-Hans`, and `zh-TW` gives `undefined`
 * (not `zh-Hans`). A tag that is not a language tag gives `undefined`. The tag is tried whole and then without its last part, so `cs-CZ-x-y` finds `cs`.
 */
export function negotiateCulture(tag: string): string | undefined {
  let canonical: string | undefined;
  try {
    canonical = Intl.getCanonicalLocales(tag)[0];
  } catch {
    return undefined;
  }
  if (canonical === undefined) {
    return undefined;
  }
  const lower = canonical.toLowerCase();
  if (
    notOffered.some((tagOfNotOffered) => lower === tagOfNotOffered || lower.startsWith(`${tagOfNotOffered}-`))
  ) {
    return undefined;
  }
  const parts = lower.split("-");
  for (let n = parts.length; n >= 1; n--) {
    const candidate = parts.slice(0, n).join("-");
    if (notOffered.includes(candidate)) {
      return undefined;
    }
    const found = byLowerCode.get(candidate) ?? aliases.get(candidate);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}

/**
 * The language to start in: the person's stored choice when it is on the list, else the first of the browser's languages (`navigator.languages`) that is, else `fallback` (English unless given).
 * A stored choice of a language that is no longer offered is ignored, not an error.
 */
export function chooseCulture(
  stored: string | null | undefined,
  browserLanguages: readonly string[],
  fallback = "en",
): string {
  if (stored !== null && stored !== undefined) {
    const own = negotiateCulture(stored);
    if (own !== undefined) {
      return own;
    }
  }
  for (const tag of browserLanguages) {
    const found = negotiateCulture(tag);
    if (found !== undefined) {
      return found;
    }
  }
  return fallback;
}
