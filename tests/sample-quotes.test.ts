// The Quotes screens of apps/sample are not written by hand: they are what `eolent-web screens` writes for quote.definition.json (the sample backend's `Quote`, a record with lines). EOLENT_WRITE_GOLDEN=1 writes them again.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "../packages/web/src/definition.ts";
import { moduleIndex, registerInModule, screenFiles } from "../packages/web/src/screens.ts";

const root = fileURLToPath(new URL("../apps/sample/src/sales/", import.meta.url));
const definition = parseDefinition(
  JSON.parse(readFileSync(`${root}quote.definition.json`, "utf8")) as unknown,
);
const written = new Map<string, string>([
  ...screenFiles(definition).map((f) => [f.path, f.text] as const),
  ["index.ts", registerInModule(moduleIndex(definition.module), definition)],
]);
if (process.env.EOLENT_WRITE_GOLDEN === "1") {
  for (const [path, text] of written) writeFileSync(`${root}modules/sales/${path}`, text);
}

describe("the Quotes screens of the sample", () => {
  it("is a record with lines", () => {
    expect(definition.lines?.plural).toBe("QuoteLines");
  });
  it.each([...written.keys()])("%s is what the generator writes", (path) => {
    expect(readFileSync(`${root}modules/sales/${path}`, "utf8")).toBe(written.get(path));
  });
});
