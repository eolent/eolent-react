import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { ESLint, Linter } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";

// Decision 3 of docs/plans/design-system-seam.md: every screen outside @eolent/ui takes its look from the parts of its contract only. The folders are found, not listed, so a new package or application
// is held to it from its first file: the sources of every package but packages/ui, the web template of @eolent/web and every application. In them the lint rule of eslint.config.js forbids class
// attributes and styling imports (the template is not linted, so the text checks below hold it and the generator's output to the same rule), and this test forbids a stylesheet that brings its own
// look: the one allowed reference is `@import "@eolent/ui/styles.css"`.
const root = join(import.meta.dirname, "..");

const subfolders = (parent: string): string[] =>
  readdirSync(join(root, parent), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, parent, entry.name, "src")))
    .map((entry) => `${parent}/${entry.name}/src`);

/** The linted folders the rule covers: every package's sources but the kit's own, and every application's. */
const linted = [
  ...subfolders("packages").filter((folder) => folder !== "packages/ui/src"),
  ...subfolders("apps"),
];
/** The web template, which is a project of its own and not linted, and the generator's output it is held to (the golden files of @eolent/web: the web project and the screens of four entities). */
const template = ["packages/web/template/src", "packages/web/golden"];
const folders = [...linted, ...template];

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

/** What a source of the template must not hold (the lint rule's checks, as text, for files that ESLint does not read). */
function sourceProblems(source: string): string[] {
  const problems: string[] = [];
  for (const match of source.matchAll(/(?<![\w$.-])(className|class|style)=[{"']/g)) {
    problems.push(`${match[1] ?? ""}=`);
  }
  for (const match of source.matchAll(
    /(?:from|import)\s+["'](tailwindcss|tailwind-merge|class-variance-authority)(?:\/[^"']*)?["']/g,
  )) {
    problems.push(`import of "${match[1] ?? ""}"`);
  }
  // Record page plan, decision 8: the kit does not style plain description lists and tables.
  for (const match of source.matchAll(/<(dl|dt|dd|table|thead|tbody|tfoot|tr|th|td)(?=[\s>/])/g)) {
    problems.push(`<${match[1] ?? ""}>`);
  }
  return problems;
}

describe("screens that use only the contract (DS1, decision 3)", () => {
  it("finds the packages and the applications, and leaves the kit itself out", () => {
    expect(linted).toEqual(
      expect.arrayContaining(["packages/shell/src", "packages/web/src", "apps/sample/src"]),
    );
    expect(linted).not.toContain("packages/ui/src");
  });

  it("the lint rule does not apply to the kit itself", async () => {
    const eslint = new ESLint({ cwd: root });
    const config = (await eslint.calculateConfigForFile(join(root, "packages/ui/src/layout.tsx"))) as
      { readonly rules?: Linter.RulesRecord } | undefined;
    expect(config?.rules?.["no-restricted-syntax"]).toBeUndefined();
  });

  it.each(linted)(
    "%s: the lint rule refuses a class or style attribute and a styling import, and leaves tests alone",
    async (folder) => {
      const eslint = new ESLint({ cwd: root });
      const source = files(folder, [".tsx"])[0] ?? files(folder, [".ts"])[0];
      expect(source, `a source file in ${folder}`).toBeDefined();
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
      expect(lint("export const a = <dl><dt>a</dt><dd>b</dd></dl>;")).toEqual([
        "no-restricted-syntax",
        "no-restricted-syntax",
        "no-restricted-syntax",
      ]);
      expect(lint("export const a = <table><tbody><tr><td>a</td></tr></tbody></table>;")).toHaveLength(4);
      expect(
        lint(
          'import { Detail, DetailList } from "@eolent/ui";\nexport const a = <DetailList><Detail label="a">b</Detail></DetailList>;',
        ),
      ).toEqual([]);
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

  it.each(template)(
    "%s: no class or style attribute and no styling import, in the template and in what the generator writes",
    (folder) => {
      const sources = files(folder, [".tsx", ".ts"]);
      expect(sources.length, `source files in ${folder}`).toBeGreaterThan(0);
      for (const source of sources) {
        expect(sourceProblems(readFileSync(join(root, source), "utf8")), source).toEqual([]);
      }
    },
  );

  it("the text check of the template finds a class, a style and a styling import", () => {
    expect(
      sourceProblems('const a = <div className="p-4" />;\nconst b = <span style={{ color: "red" }} />;'),
    ).toEqual(["className=", "style="]);
    // An attribute right after a spread or on a line of its own is found too; a name that only ends in one (data-class) is not an attribute of the rule.
    expect(
      sourceProblems(
        'const a = <div {...rest}className="p-4" />;\nconst b = <div\nstyle={{}} />;\nconst c = <i data-class="x" />;',
      ),
    ).toEqual(["className=", "style="]);
    expect(sourceProblems('import { cva } from "class-variance-authority";\nimport "tailwindcss";')).toEqual([
      'import of "class-variance-authority"',
      'import of "tailwindcss"',
    ]);
    expect(sourceProblems('import { Stack } from "@eolent/ui";\nconst a = <Stack gap="sm" />;')).toEqual([]);
    // A plain description list or table is found; a part whose name starts the same (Table, DetailList) or a type argument is not.
    expect(
      sourceProblems(
        'const a = <dl>\n<dt>a</dt><dd>b</dd></dl>;\nconst b = <table><tr><th scope="col">x</th></tr></table>;',
      ),
    ).toEqual(["<dl>", "<dt>", "<dd>", "<table>", "<tr>", "<th>"]);
    expect(
      sourceProblems(
        "const a = <Table><TableRow /></Table>;\nconst b = <DetailList />;\nconst c = f<td_x>(1);",
      ),
    ).toEqual([]);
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
