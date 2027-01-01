// The screens of an entity with several records at once (definition version 2, `bulk`, hub ADR 0051), against golden/bulk:
// EOLENT_WRITE_GOLDEN=1 rewrites it from this package's output, and every change shows in the diff of the files.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const golden = fileURLToPath(new URL("../golden/bulk", import.meta.url));

const note: EntityDefinition = {
  definitionVersion: 2,
  module: "Notes",
  entity: "Note",
  plural: "Notes",
  apiPath: "notes",
  idParam: "noteId",
  operationPrefix: "notesNotes",
  fields: [
    { name: "title", type: "string", required: true, length: 120 },
    { name: "amount", type: "decimal", required: false },
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
  softDelete: true,
  bulk: { change: ["title", "amount"] },
};

const page = (e: EntityDefinition): string => screenFiles(e).find((f) => f.path === "note.tsx")?.text ?? "";

describe("the bulk block of a definition", () => {
  it("needs version 2, fields it names and an operation to do", () => {
    expect(parseDefinition(note).bulk).toEqual({ change: ["title", "amount"] });
    expect(() => parseDefinition({ ...note, definitionVersion: 1, softDelete: false })).toThrow(
      /definitionVersion 2/,
    );
    expect(() => parseDefinition({ ...note, bulk: { change: ["missing"] } })).toThrow(/names of fields/);
    expect(() => parseDefinition({ ...note, bulk: { other: 1 } })).toThrow(/at most change/);
    const readOnly = note.fields.map((f) => (f.name === "title" ? { ...f, readOnly: true } : f));
    expect(() => parseDefinition({ ...note, fields: readOnly })).toThrow(/read-only field or the import key/);
    expect(() => parseDefinition({ ...note, import: true, create: true, importKey: "title" })).toThrow(
      /read-only field or the import key/,
    );
    expect(() => parseDefinition({ ...note, update: false })).toThrow(/needs an entity with an update/);
    expect(() =>
      parseDefinition({ ...note, update: false, delete: false, softDelete: false, bulk: {} }),
    ).toThrow(/delete or an update/);
  });
});

describe("the list of an entity with bulk", () => {
  it("has the calls of what the entity can do", () => {
    const written = page(note);
    expect(written).toContain('useBulkAccess("Notes.Notes")');
    expect(written).toContain('"/api/v1/notes/actions/delete-many"');
    expect(written).toContain('"/api/v1/notes/actions/restore-many"');
    expect(written).toContain('"/api/v1/notes/actions/change-many"');
    expect(written).toContain('.filter((spec) => ["title", "amount"].includes(spec.name))');
    expect(written).toContain("deleted: showDeleted,");

    const hard = page({ ...note, softDelete: false, bulk: {} });
    expect(hard).toContain('"/api/v1/notes/actions/delete-many"');
    expect(hard).not.toContain("restore-many");
    expect(hard).not.toContain("change-many");
    expect(hard).not.toContain("bulkFields");
  });

  it("is as before without bulk", () => {
    const without = Object.fromEntries(Object.entries(note).filter(([name]) => name !== "bulk"));
    expect(page(without as unknown as EntityDefinition)).not.toContain("bulk");
  });
});

describe("golden/bulk", () => {
  const written = new Map(screenFiles(note).map((f) => [`notes/${f.path}`, f.text] as const));
  if (process.env.EOLENT_WRITE_GOLDEN === "1") {
    for (const [path, text] of written) {
      mkdirSync(dirname(join(golden, path)), { recursive: true });
      writeFileSync(join(golden, path), text);
    }
  }
  it.each([...written.keys()])("%s is the same", (path) => {
    expect(readFileSync(join(golden, path), "utf8")).toBe(written.get(path));
  });
});
