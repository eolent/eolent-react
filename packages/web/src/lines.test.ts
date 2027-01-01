// The screens of an entity with lines (definition `lines`), held to golden/lines; `UPDATE_GOLDEN=1` writes them again.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const golden = fileURLToPath(new URL("../golden/lines", import.meta.url));
const json = JSON.parse(readFileSync(join(golden, "quote.definition.json"), "utf8")) as EntityDefinition &
  Required<Pick<EntityDefinition, "lines">>;
const files = (definition: unknown): Map<string, string> =>
  new Map(screenFiles(parseDefinition(definition)).map((file) => [file.path, file.text]));
const page = (definition: unknown): string => files(definition).get("quote.tsx") ?? "";

describe("the screens of an entity with lines", () => {
  it("are those of golden/lines", () => {
    for (const [path, text] of files(json)) {
      const file = join(golden, "sales", path);
      if (process.env.UPDATE_GOLDEN === "1") {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
      }
      expect(text, path).toBe(readFileSync(file, "utf8"));
    }
  });

  it("send the lines with the record, ask the server for the amounts and compute none themselves", () => {
    const text = page(json);
    expect(text).toContain('client.post("/api/v1/quotes/actions/preview"');
    expect(text).toContain("lines: sent.map(lineBody)");
    expect(text).toContain("...(lines === undefined ? {} : { lines: lines.map(lineBody) })");
    // Opening the record just created asks nothing about leaving.
    expect(text).toContain("setCreated(quote.id);");
    expect(text).not.toContain("quantity *");
  });

  it("have no preview where the server computes nothing", () => {
    const text = page({ ...json, lines: { ...json.lines, computed: [], totals: [] } });
    expect(text).not.toContain("actions/preview");
    expect(text).toContain("<LinesTable");
  });

  it("have no editor where the entity is never created or changed", () => {
    const text = page({ ...json, create: false, update: false, delete: false });
    expect(text).toContain("lines={useQuoteLines()}");
    expect(text).not.toContain("LinesTable");
    expect(text).not.toContain("lineBody");
  });

  it("have the editor in the open record only, where there is no create", () => {
    const text = page({ ...json, create: false });
    expect(text).not.toContain("<LinesTable");
    expect(text).toContain("save: (quote, changes, lines) =>");
  });

  it("refuse a definition whose lines are not described", () => {
    const refused = (lines: unknown, message: string): void => {
      expect(() => parseDefinition({ ...json, lines })).toThrow(message);
    };
    refused({ ...json.lines, fields: [] }, "lines.fields must be a non-empty list");
    refused({ ...json.lines, apiPath: "Quote Lines" }, "lines.apiPath");
    refused({ ...json.lines, references: {} }, "productId refers to Product");
    refused(
      { ...json.lines, totals: [{ name: "title", type: "decimal" }] },
      "is the name of another property",
    );
    refused({ ...json.lines, computed: [{ name: "amount", type: "money" }] }, "the type of amount");
    refused({ ...json.lines, other: true }, "lines has a property it does not know");
    expect(() => parseDefinition({ ...json, definitionVersion: 1 })).toThrow("definitionVersion 2");
  });
});
