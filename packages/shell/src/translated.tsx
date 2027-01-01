import type { Problem } from "@eolent/api-client";
import { FormField, Input, Select, Stack, Text, Textarea } from "@eolent/ui";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { fieldErrors } from "./data.tsx";
import { useCulture, useT } from "./i18n.tsx";

/** The texts of the languages other than the main one, as the API has them: language, then property (hub `spec/content-languages.md`). */
export type Translations = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** A translated property of a form. */
export interface TranslatedSpec {
  readonly name: string;
  readonly label: string;
  readonly maxLength?: number;
  /** A long text gets a `Textarea`. */
  readonly multiline?: boolean;
}

/**
 * The tenant's content languages, the main one first, from `GET /api/v1/localization/content-languages`; null while it loads and when it cannot be read (the form then has the main texts only, which
 * changes no translation). `load` must keep its identity between renders (`useCallback`).
 */
export function useContentLanguages(
  load: (signal: AbortSignal) => Promise<{ readonly languages: readonly string[] }>,
): readonly string[] | null {
  const [languages, setLanguages] = useState<readonly string[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(
      (answer) => {
        if (!controller.signal.aborted) {
          setLanguages(answer.languages);
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setLanguages(null);
        }
      },
    );
    return () => {
      controller.abort();
    };
  }, [load]);
  return languages;
}

/** The text of a property in the language a read asked for (`?language=`), else the main one. */
export function localizedText<K extends string>(
  record: { readonly localized?: Readonly<Record<string, string>> | null } & Readonly<
    Partial<Record<K, string | null>>
  >,
  property: K,
): string {
  // An empty translation is no translation.
  const text = record.localized?.[property];
  return text === undefined || text === "" ? (record[property] ?? "") : text;
}

/**
 * The `translations` of a merge patch from what the record had to what the form has: only what changed, null for a text that was emptied, and undefined when nothing changed. For a create, `before` is
 * empty, so the answer holds the texts that were written. A language `after` does not mention is left as it is.
 */
export function translationsPatch(
  before: Translations,
  after: Translations,
): Record<string, Record<string, string | null>> | undefined {
  const patch: Record<string, Record<string, string | null>> = {};
  for (const language of Object.keys(after)) {
    const old = before[language] ?? {};
    const now = after[language] ?? {};
    for (const property of new Set([...Object.keys(old), ...Object.keys(now)])) {
      const oldText = old[property] ?? "";
      const text = now[property] ?? "";
      if (text.trim() === "" ? oldText !== "" : text !== oldText) {
        (patch[language] ??= {})[property] = text.trim() === "" ? null : text;
      }
    }
  }
  return Object.keys(patch).length === 0 ? undefined : patch;
}

/** The name of a language in the reader's language, or its tag when the browser knows none. */
function languageName(tag: string, culture: string): string {
  try {
    return new Intl.DisplayNames([culture], { type: "language" }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/**
 * The texts of a record in the other content languages, below the fields of the main one: a choice of language, which says where a text is missing, and one field for each translated property.
 * It renders nothing when the tenant keeps one language. The caller keeps the value and sends `translationsPatch` of it.
 */
export function TranslatedFields(props: {
  readonly idPrefix: string;
  /** The content languages, the main one first ({@link useContentLanguages}). */
  readonly languages: readonly string[] | null;
  readonly specs: readonly TranslatedSpec[];
  /** The values of the main language, by property name: a property that has one and no translation is marked as missing. */
  readonly main: Readonly<Record<string, string | null | undefined>>;
  readonly value: Translations;
  readonly onChange: (value: Translations) => void;
  /** The problem of the last save: its errors at `/translations/…` are shown at their field, and their language is chosen. */
  readonly problem?: Problem | undefined;
  readonly disabled?: boolean;
}): ReactNode {
  const t = useT();
  const culture = useCulture();
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const others = props.languages?.slice(1) ?? [];
  const errors = fieldErrors(props.problem);
  // The first refusal that is about a language offered here: one about another text must not hide it.
  const refusedLanguage = Object.keys(errors)
    .filter((field) => field.startsWith("translations/"))
    .map((field) => field.split("/")[1] ?? "")
    .find((tag) => others.includes(tag));
  // Each refusal chooses its language once; the person may then look at another one.
  useEffect(() => {
    if (refusedLanguage !== undefined) {
      setChosen(refusedLanguage);
    }
  }, [props.problem, refusedLanguage]);
  const language = chosen !== undefined && others.includes(chosen) ? chosen : others[0];
  if (props.languages === null || language === undefined) {
    return null;
  }
  const main = props.languages[0] ?? "";
  const missing = (tag: string): boolean =>
    props.specs.some(
      (spec) => (props.main[spec.name] ?? "") !== "" && (props.value[tag]?.[spec.name] ?? "") === "",
    );
  const set = (property: string, text: string): void => {
    props.onChange({ ...props.value, [language]: { ...props.value[language], [property]: text } });
  };
  return (
    <Stack gap="sm">
      <FormField htmlFor={`${props.idPrefix}-language`} label={t("shell.translations.language")}>
        <Select
          id={`${props.idPrefix}-language`}
          maxWidth="md"
          value={language}
          onChange={(event) => {
            setChosen(event.target.value);
          }}
        >
          {others.map((tag) => (
            <option key={tag} value={tag}>
              {missing(tag)
                ? t("shell.translations.missing", { language: languageName(tag, culture) })
                : languageName(tag, culture)}
            </option>
          ))}
        </Select>
      </FormField>
      <Text size="sm" tone="muted">
        {t("shell.translations.main", { language: languageName(main, culture) })}
      </Text>
      {props.specs.map((spec) => {
        const id = `${props.idPrefix}-${language}-${spec.name}`;
        const error = errors[`translations/${language}/${spec.name}`];
        const field = {
          id,
          lang: language,
          value: props.value[language]?.[spec.name] ?? "",
          disabled: props.disabled === true,
          maxLength: spec.maxLength,
          "aria-invalid": error === undefined ? undefined : true,
          "aria-describedby": error === undefined ? undefined : `${id}-error`,
          onChange: (event: { readonly target: { readonly value: string } }) => {
            set(spec.name, event.target.value);
          },
        };
        return (
          <FormField key={id} htmlFor={id} label={spec.label} error={error}>
            {spec.multiline === true ? <Textarea {...field} /> : <Input {...field} />}
          </FormField>
        );
      })}
    </Stack>
  );
}
