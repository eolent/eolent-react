// What the plain kit's parts share: joining class names, the theme switch, and turning the contract's steps into the custom properties that styles.css reads.
import type { CSSProperties, ReactNode } from "react";
import type { Breakpoint, Responsive, ThemeMode, Ui } from "./types.ts";

type ClassInput = Parameters<Ui["cn"]>[number];

function names(input: ClassInput): string[] {
  if (typeof input === "string") {
    return input === "" ? [] : [input];
  }
  if (typeof input === "number" || typeof input === "bigint") {
    return [String(input)];
  }
  if (Array.isArray(input)) {
    return (input as ClassInput[]).flatMap(names);
  }
  if (typeof input === "object" && input !== null) {
    return Object.entries(input).flatMap(([name, on]) => (on === true ? [name] : []));
  }
  return [];
}

/** Joins class names and leaves out what is not a name. The plain kit has no utility classes, so there is nothing to override: names are only joined. */
export const cn: Ui["cn"] = (...inputs) => names(inputs).join(" ");

export const resolveTheme: Ui["resolveTheme"] = (mode: ThemeMode, prefersDark) =>
  mode === "system" ? (prefersDark ? "dark" : "light") : mode;

/** The contract's theme switch: the `dark` class on the element, under which styles.css defines the dark values of the token variables. */
export const applyTheme: Ui["applyTheme"] = (element, mode, prefersDark) => {
  const resolved = resolveTheme(mode, prefersDark);
  element.classList.toggle("dark", resolved === "dark");
  return resolved;
};

/** Whether a slot holds something to show (`false`, `null`, `undefined` and `""` do not). */
export function shows(node: ReactNode): boolean {
  return node !== undefined && node !== null && typeof node !== "boolean" && node !== "";
}

const widths = ["base", "sm", "md", "lg"] as const;

/**
 * A responsive value of the contract as custom properties: `--<name>-base`, `--<name>-sm`, ... with the value of each width given. styles.css reads them in its media queries, each width falling back
 * to the one below it. A `base` that is not given (or given as `undefined`) takes `fallback`.
 */
export function responsive<T extends string | number>(
  name: string,
  value: Responsive<T> | undefined,
  map: (step: T) => string,
  fallback?: T,
): CSSProperties {
  const style: Record<string, string> = {};
  const object: { readonly base?: T | undefined } & Partial<Record<Breakpoint, T | undefined>> =
    value === undefined ? {} : typeof value === "object" ? value : { base: value };
  for (const width of widths) {
    const step = object[width] ?? (width === "base" ? fallback : undefined);
    if (step !== undefined) {
      style[`--${name}-${width}`] = map(step);
    }
  }
  return style;
}

/** The plain kit's spacing scale, as its own variables (styles.css): a different scale from the default kit's, on purpose. */
export const space = (step: string): string => `var(--plain-space-${step})`;
