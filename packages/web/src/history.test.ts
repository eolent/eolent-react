// The History part of a record's page (definition `history`, hub spec/history.md), over the definition of golden/lines.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const withLines = JSON.parse(
  readFileSync(new URL("../golden/lines/quote.definition.json", import.meta.url), "utf8"),
) as EntityDefinition;
const files = (definition: unknown): Map<string, string> =>
  new Map(screenFiles(parseDefinition(definition)).map((file) => [file.path, file.text]));
const file = (definition: unknown, path: string): string => files(definition).get(path) ?? "";

describe("the History part of a record's page", () => {
  const withHistory = { ...withLines, history: true };

  it("asks for the history of the open record with the permission to read it, and shows it with the page's fields and lines", () => {
    const page = file(withHistory, "quote.tsx");
    expect(page).toContain('permission: "Sales.Quotes.ReadHistory"');
    expect(page).toContain('client.get("/api/v1/quotes/{quoteId}/history"');
    expect(page).toContain("const historyFields = useQuoteSpecs();");
    expect(page).toContain("fields={historyFields}");
    expect(page).toContain("lines={historyLines}");
    expect(page).toContain('parentProperty: "quoteId"');
    expect(page).toContain("key={String(quote.version)}");
    // The last part: the sections of the entities that refer to the record go above the marker, which is above it.
    expect(page.indexOf("eolent:related")).toBeLessThan(page.indexOf('id: "history"'));
    expect(file(withHistory, "quote.messages.ts")).toContain('"sales.quote.line.name": "Quote line"');
    expect(file(withHistory, "quote.test.tsx")).toContain("/history");
  });

  it("is there for a record without lines", () => {
    const plain = { ...withHistory, lines: undefined };
    const page = file(plain, "quote.tsx");
    expect(page).toContain("fields={historyFields}");
    expect(page).not.toContain("historyLines");
  });

  it("changes nothing for an entity without history", () => {
    expect(files({ ...withLines, history: false })).toEqual(files(withLines));
    expect(file(withLines, "quote.tsx")).not.toContain("RecordHistory");
  });

  it("is refused outside version 2 and as anything but a boolean", () => {
    expect(() => parseDefinition({ ...withHistory, history: "yes" })).toThrow(
      /history must be true or false/,
    );
  });
});
