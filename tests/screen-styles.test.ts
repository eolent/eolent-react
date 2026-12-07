import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { ESLint, Linter } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

// Decision 3 of docs/plans/design-system-seam.md: the folders whose screens take their look from the @eolent/ui contract only. Each screen pull request of DS1c to DS1i adds its folder here and to
// `contractOnlyFolders` of eslint.config.js (the first test fails when the two lists differ). In these folders the lint rule forbids class attributes and styling imports, and this test forbids a
// stylesheet that brings its own look: the one allowed reference is `@import "@eolent/ui/styles.css"`.
const folders = [
  "packages/shell/src",
  "packages/identity/src",
  "packages/tenants/src",
  "packages/parties/src",
  "packages/audit/src",
  "packages/invoicing/src",
];

const root = join(import.meta.dirname, "..");

function files(folder: string, extensions: readonly string[]): string[] {
  return readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter(
      (name) => extensions.some((extension) => name.endsWith(extension)) && !/\.test\.[^.]+$/.test(name),
    )
    .map((name) => join(folder, name));
}

/** What a stylesheet of a converted folder must not hold; an empty list is a stylesheet that only uses the contract. */
function stylesheetProblems(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const problems: string[] = [];
  for (const match of text.matchAll(/@import\s+(?:url\()?\s*["']([^"']+)["']/g)) {
    if (match[1] !== "@eolent/ui/styles.css") {
      problems.push(`@import "${match[1] ?? ""}"`);
    }
  }
  for (const directive of [
    "@source",
    "@apply",
    "@theme",
    "@tailwind",
    "@config",
    "@plugin",
    "@utility",
    "@variant",
  ]) {
    if (new RegExp(`${directive}\\b`).test(text)) {
      problems.push(directive);
    }
  }
  if (/!\s*important/i.test(text)) {
    problems.push("!important");
  }
  return problems;
}

describe("screens that use only the contract (DS1, decision 3)", () => {
  it("the lint rule covers the same folders as this test", async () => {
    const { contractOnlyFolders } = (await import(pathToFileURL(join(root, "eslint.config.js")).href)) as {
      contractOnlyFolders: string[];
    };
    expect([...contractOnlyFolders].sort()).toEqual([...folders].sort());
  });

  it.each(folders)(
    "%s: the lint rule refuses a class or style attribute and a styling import, and leaves tests alone",
    async (folder) => {
      const eslint = new ESLint({ cwd: root });
      const source = files(folder, [".tsx"])[0];
      expect(source, `a .tsx file in ${folder}`).toBeDefined();
      const config = (await eslint.calculateConfigForFile(join(root, source ?? ""))) as
        { readonly rules?: Linter.RulesRecord } | undefined;
      const rules = {
        "no-restricted-syntax": config?.rules?.["no-restricted-syntax"],
        "no-restricted-imports": config?.rules?.["no-restricted-imports"],
      } as Linter.RulesRecord;
      const linter = new Linter({ configType: "flat" });
      const lint = (code: string): string[] =>
        linter
          .verify(
            code,
            [
              {
                files: ["**/*.tsx"],
                languageOptions: {
                  parser: tseslint.parser,
                  parserOptions: { ecmaFeatures: { jsx: true } },
                },
                rules,
              },
            ],
            "probe.tsx",
          )
          .map((message) => message.ruleId ?? message.message);
      expect(lint('export const a = <div className="p-4" />;')).toEqual(["no-restricted-syntax"]);
      expect(lint('export const a = <div class="p-4" />;')).toEqual(["no-restricted-syntax"]);
      expect(lint("export const a = <div style={{ paddingLeft: 8 }} />;")).toEqual(["no-restricted-syntax"]);
      expect(lint('import { twMerge } from "tailwind-merge";\nexport const a = twMerge;')).toEqual([
        "no-restricted-imports",
      ]);
      expect(lint('import { cva } from "class-variance-authority";\nexport const a = cva;')).toEqual([
        "no-restricted-imports",
      ]);
      expect(lint('import "tailwindcss";')).toEqual(["no-restricted-imports"]);
      expect(lint('import { Stack } from "@eolent/ui";\nexport const a = <Stack gap="sm" />;')).toEqual([]);
      const test = join(root, folder, "probe.test.tsx");
      const testConfig = (await eslint.calculateConfigForFile(test)) as
        { readonly rules?: Linter.RulesRecord } | undefined;
      expect(testConfig?.rules?.["no-restricted-syntax"]).toBeUndefined();
    },
  );

  it.each(folders)("%s: no stylesheet brings a look of its own", (folder) => {
    for (const sheet of files(folder, [".css"])) {
      expect(
        stylesheetProblems(readFileSync(join(root, sheet), "utf8")),
        relative(root, join(root, sheet)),
      ).toEqual([]);
    }
  });

  it("the stylesheet check allows the contract's entry point and refuses Tailwind and !important", () => {
    expect(
      stylesheetProblems('@import "@eolent/ui/styles.css";\nbody { color: var(--foreground); }'),
    ).toEqual([]);
    expect(
      stylesheetProblems(
        '@import "tailwindcss";\n@source "../x";\n@theme { --c: red; }\n.a { @apply p-4; color: red !important; }\n/* @apply in a comment */',
      ),
    ).toEqual(['@import "tailwindcss"', "@source", "@apply", "@theme", "!important"]);
  });
});
