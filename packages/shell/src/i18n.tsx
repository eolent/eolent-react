import { createContext, use, useCallback } from "react";
import type { ReactNode } from "react";
import { createTranslator, shellMessages } from "./translator.ts";
import type { Translator } from "./translator.ts";

const defaultTranslator = createTranslator({ culture: "en", messages: shellMessages });
const I18nContext = createContext<Translator>(defaultTranslator);

/** Provides the translator. Without it the shell's own English texts are used, and every other key shows as itself. */
export function I18nProvider(props: {
  readonly translator: Translator;
  readonly children?: ReactNode;
}): ReactNode {
  return <I18nContext value={props.translator}>{props.children}</I18nContext>;
}

/** The `t` function of the nearest translator. */
export function useT(): Translator["t"] {
  return use(I18nContext).t;
}

/** The culture of the nearest translator. */
export function useCulture(): string {
  return use(I18nContext).culture;
}

/**
 * A date written for the reader's culture (`2026-11-25` as `Nov 25, 2026` or `25. 11. 2026`). The backend's dates are calendar dates without a zone, so the formatting is done in UTC to keep the day;
 * a value that is not a date is returned as it is.
 */
export function useDate(): (date: string | null | undefined) => string {
  const culture = useCulture();
  // One function per culture: a search or an effect may depend on it.
  return useCallback(
    (date: string | null | undefined) => {
      if (date === null || date === undefined || date === "") {
        return "";
      }
      const parsed = new Date(`${date.slice(0, 10)}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) {
        return date;
      }
      try {
        return new Intl.DateTimeFormat(culture, { dateStyle: "medium", timeZone: "UTC" }).format(parsed);
      } catch {
        return date;
      }
    },
    [culture],
  );
}

/**
 * A moment written for the reader's culture, date and time (`2026-12-15T09:30:00Z` as `Dec 15, 2026, 10:30:00 AM` in Prague): `dateStyle` and `timeStyle` `medium`, in the browser's time zone (the kit has no time-zone setting of the user; `timeZone` sets one, for a test or
 * a later setting). A value that is not a moment is returned as it is, an empty one as an empty text. For a calendar date without a time use `useDate`, which keeps the day.
 */
export function useDateTime(timeZone?: string): (value: string | null | undefined) => string {
  const culture = useCulture();
  return useCallback(
    (value: string | null | undefined) => {
      if (value === null || value === undefined || value === "") {
        return "";
      }
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) {
        return value;
      }
      try {
        return new Intl.DateTimeFormat(culture, {
          dateStyle: "medium",
          timeStyle: "medium",
          ...(timeZone === undefined ? {} : { timeZone }),
        }).format(parsed);
      } catch {
        return value;
      }
    },
    [culture, timeZone],
  );
}
