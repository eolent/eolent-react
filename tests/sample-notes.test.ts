// The Notes screens of apps/sample are not written by hand: they are what `eolent-web screens` writes for note.definition.json (the soft-deleted `Note` of the sample backend), so the browser tests run the generator's output.
// EOLENT_WRITE_GOLDEN=1 writes them again.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "../packages/web/src/definition.ts";
import { moduleIndex, registerInModule, screenFiles } from "../packages/web/src/screens.ts";

const root = fileURLToPath(new URL("../apps/sample/src/notes/", import.meta.url));
const definition = parseDefinition(
  JSON.parse(readFileSync(`${root}note.definition.json`, "utf8")) as unknown,
);
const written = new Map<string, string>([
  ...screenFiles(definition).map((f) => [f.path, f.text] as const),
  ["index.ts", registerInModule(moduleIndex(definition.module), definition)],
]);
if (process.env.EOLENT_WRITE_GOLDEN === "1") {
  for (const [path, text] of written) writeFileSync(`${root}modules/notes/${path}`, text);
}

describe("the Notes screens of the sample", () => {
  it("is a soft-deleted entity", () => {
    expect(definition.softDelete).toBe(true);
  });
  it.each([...written.keys()])("%s is what the generator writes", (path) => {
    expect(readFileSync(`${root}modules/notes/${path}`, "utf8")).toBe(written.get(path));
  });
});
