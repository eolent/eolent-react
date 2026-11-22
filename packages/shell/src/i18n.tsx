import { createContext, useContext } from "react";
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
  return useContext(I18nContext).t;
}

/** The culture of the nearest translator. */
export function useCulture(): string {
  return useContext(I18nContext).culture;
}
