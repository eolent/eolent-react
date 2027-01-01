/** The rules and the text of a JSON field (hub spec/api-conventions.md, "JSON fields"), shared by the forms and the import of a file. */
import type { MessageValues } from "./translator.ts";

type Translate = (key: string, values?: MessageValues) => string;

/** How deep the value of a JSON field may be nested (hub spec/api-conventions.md, "JSON fields"): the object itself is the first level. */
const jsonMaxDepth = 32;

/** The first rule of a JSON field that the text of a form breaks, as a message; undefined when it breaks none. */
export function jsonProblem(text: string, maxLength: number | undefined, t: Translate): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return t("shell.validation.json");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return t("shell.validation.jsonObject");
  }
  const pending: (readonly [unknown, number])[] = [[parsed, 1]];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const [value, depth] = next;
    if (typeof value === "string" && value.includes("\u0000")) {
      return t("shell.validation.jsonCharacter");
    }
    if (typeof value !== "object" || value === null) {
      continue;
    }
    if (depth > jsonMaxDepth) {
      return t("shell.validation.jsonDepth", { max: jsonMaxDepth });
    }
    for (const [name, member] of Object.entries(value)) {
      if (name.includes("\u0000")) {
        return t("shell.validation.jsonCharacter");
      }
      pending.push([member, depth + 1]);
    }
  }
  // Counted as the backend counts: the value written without insignificant white space.
  return maxLength !== undefined && JSON.stringify(parsed).length > maxLength
    ? t("shell.validation.jsonLength", { max: maxLength })
    : undefined;
}

/** The text of a JSON field as the value of the request: the object, `null` for an empty box. Text that is not JSON stays text, so that the backend refuses it, like the number helpers. */
export function jsonOrNull(text: string | undefined): unknown {
  const value = (text ?? "").trim();
  if (value === "") {
    return null;
  }
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return value;
  }
}

/** The value of a JSON field of a record as the text of a form and of the read view: indented; empty for no value. */
export function jsonText(value: unknown): string {
  if (typeof value === "string") {
    // Already text: the value of a form that was not read from a record.
    return value;
  }
  return value === null || value === undefined ? "" : JSON.stringify(value, null, 2);
}
