import { existsSync } from "node:fs";
import { join } from "node:path";
import { IntlMessageFormat } from "../packages/shell/node_modules/intl-messageformat/index.js";
import { describe, expect, it } from "vitest";
import { auditMessages } from "../packages/audit/src/messages.ts";
import { identityMessages } from "../packages/identity/src/messages.ts";
import { jobsMessages } from "../packages/jobs/src/messages.ts";
import { settingsMessages } from "../packages/settings/src/messages.ts";
import { supportedCultures } from "../packages/shell/src/cultures.ts";
import { shellMessages } from "../packages/shell/src/translator.ts";
import { tenantsMessages } from "../packages/tenants/src/messages.ts";
import { webhooksMessages } from "../packages/webhooks/src/messages.ts";

// The languages of the languages plan (eolent/eolent docs/languages.md): every language of the list that this repository has finished is in `expected`, and for each of them every source of texts has its file. A file
// of a language that is not expected yet must be complete as well, so a half file never lands. A file has exactly the keys of English, the named arguments of each message, and the plural and select forms the
// language needs (Polish `one`, `few`, `many` and `other`; Japanese `other`); a message is valid ICU.
const expected: readonly string[] = ["de", "es", "fr", "it", "pt-BR", "pl", "nl", "sk", "ja", "zh-Hans"];
const others = supportedCultures.map((c) => c.code).filter((code) => code !== "en" && code !== "cs");

type Messages = Readonly<Record<string, string>>;
const sources: readonly {
  readonly name: string;
  readonly folder: string;
  readonly prefix: string;
  readonly en: Messages;
}[] = [
  { name: "shell", folder: "shell", prefix: "shell-messages", en: shellMessages },
  { name: "identity", folder: "identity", prefix: "messages", en: identityMessages.en ?? {} },
  { name: "tenants", folder: "tenants", prefix: "messages", en: tenantsMessages.en ?? {} },
  { name: "audit", folder: "audit", prefix: "messages", en: auditMessages.en ?? {} },
  { name: "jobs", folder: "jobs", prefix: "messages", en: jobsMessages.en ?? {} },
  { name: "settings", folder: "settings", prefix: "messages", en: settingsMessages.en ?? {} },
  { name: "webhooks", folder: "webhooks", prefix: "messages", en: webhooksMessages.en ?? {} },
];

interface Ast {
  readonly type: number;
  readonly value?: string;
  readonly options?: Readonly<Record<string, { readonly value: readonly Ast[] }>>;
  readonly children?: readonly Ast[];
}
// The element types of the ICU parser: 1 argument, 2 number, 3 date, 4 time, 5 select, 6 plural, 8 tag.
const argumentTypes = new Set([1, 2, 3, 4, 5, 6]);

/** The named arguments of a message, and for each plural or select the categories it has, as sorted lists. */
function shapeOf(text: string, culture: string): { args: string[]; forms: string[] } {
  const args = new Set<string>();
  const forms: string[] = [];
  const walk = (nodes: readonly Ast[]): void => {
    for (const node of nodes) {
      if (argumentTypes.has(node.type) && node.value !== undefined) {
        args.add(node.value);
      }
      if ((node.type === 5 || node.type === 6) && node.options !== undefined) {
        forms.push(
          `${node.type === 6 ? "plural" : "select"}:${node.value ?? ""}:${Object.keys(node.options).sort().join(",")}`,
        );
        for (const option of Object.values(node.options)) {
          walk(option.value);
        }
      }
      if (node.children !== undefined) {
        walk(node.children);
      }
    }
  };
  walk(new IntlMessageFormat(text, culture).getAst());
  return { args: [...args].sort(), forms: forms.sort() };
}

/** The plural categories a language needs: those its rules give the integers 0 to 1000, and `other`. */
function requiredPlurals(culture: string): string[] {
  const rules = new Intl.PluralRules(culture);
  const found = new Set<string>(["other"]);
  for (let n = 0; n <= 1000; n++) {
    found.add(rules.select(n));
  }
  return [...found].sort();
}

const exactCategories = /^(=\d+)$/;

describe.each(others)("the language %s", (culture) => {
  describe.each(sources)("in $name", (source) => {
    const file = join(
      import.meta.dirname,
      "..",
      "packages",
      source.folder,
      "src",
      `${source.prefix}.${culture}.ts`,
    );
    if (!existsSync(file)) {
      it.runIf(expected.includes(culture))("has its file", () => {
        expect.fail(`${file} is missing`);
      });
      return;
    }
    it("has exactly the keys of English, the same named arguments and the plural forms the language needs", async () => {
      const loaded = (await import(file)) as { default: Messages };
      const messages = loaded.default;
      expect(Object.keys(messages).sort()).toEqual(Object.keys(source.en).sort());
      const needed = requiredPlurals(culture);
      for (const [key, english] of Object.entries(source.en)) {
        const text = messages[key] ?? "";
        expect(text.trim(), `${key} is empty`).not.toBe("");
        const base = shapeOf(english, "en");
        const own = shapeOf(text, culture);
        expect(own.args, `${key}: named arguments`).toEqual(base.args);
        const plurals = own.forms.filter((f) => f.startsWith("plural:"));
        expect(plurals.length, `${key}: plural count`).toBe(
          base.forms.filter((f) => f.startsWith("plural:")).length,
        );
        for (const form of plurals) {
          const categories = (form.split(":")[2] ?? "").split(",").filter((c) => !exactCategories.test(c));
          for (const category of needed) {
            expect(categories, `${key}: plural needs "${category}" for ${culture}`).toContain(category);
          }
        }
        expect(
          own.forms.filter((f) => f.startsWith("select:")),
          `${key}: select forms`,
        ).toEqual(base.forms.filter((f) => f.startsWith("select:")));
      }
    });
  });
});
