import { Select } from "@eolent/ui";
import type { ReactNode } from "react";
import { supportedCultures } from "./cultures.ts";
import { useT } from "./i18n.tsx";

/**
 * The language picker: every language of {@link supportedCultures} by its own name (`Deutsch`, `Čeština`), so a person finds theirs whatever language the page is in. The caller keeps the choice (the existing
 * preference) and reloads the translator for the new culture. A `culture` that is not on the list (a stored `cs-CZ`) shows the language it falls under.
 */
export function CulturePicker(props: {
  readonly culture: string;
  readonly onChange: (culture: string) => void;
  readonly id?: string;
}): ReactNode {
  const t = useT();
  const language = props.culture.split("-")[0] ?? props.culture;
  const shown =
    supportedCultures.find((c) => c.code.toLowerCase() === props.culture.toLowerCase())?.code ??
    supportedCultures.find((c) => c.code.toLowerCase() === language.toLowerCase())?.code ??
    "en";
  return (
    <Select
      {...(props.id === undefined ? {} : { id: props.id })}
      aria-label={t("shell.language.label")}
      maxWidth="md"
      value={shown}
      onChange={(event) => {
        props.onChange(event.target.value);
      }}
    >
      {supportedCultures.map((c) => (
        <option key={c.code} value={c.code} lang={c.code}>
          {c.endonym}
        </option>
      ))}
    </Select>
  );
}
