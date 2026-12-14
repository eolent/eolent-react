// The output of this package against what the .NET command line (Eolent.Cli 0.2.0-alpha.4) wrote for the same application
// and entities: `eolent new Golden --web`, then `module add Tracker --entity Ticket --ui` and three `entity add --ui`
// (golden/dotnet-oidc is the web project as written, golden/dotnet-modules its src/modules after the four entities).
// Both command lines now write the screens by calling this package, so golden/dotnet-modules moves with the generator:
// EOLENT_WRITE_GOLDEN=1 rewrites it from this package's output, and every change shows in the diff of the files.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { EntityDefinition, FieldDefinition } from "./definition.ts";
import { moduleIndex, registerInModule, registerModule, screenFiles } from "./screens.ts";
import { webFiles } from "./template.ts";

const golden = fileURLToPath(new URL("../golden", import.meta.url));
// The template's lock file came after the .NET template that these files are; template-lock.test.ts checks it.
const lockFile = "package-lock.json";
const read = (path: string): string => readFileSync(join(golden, path), "utf8");
const walk = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const base = {
  definitionVersion: 1 as const,
  module: "Tracker",
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {},
};
const name: FieldDefinition = { name: "name", type: "string", required: true, length: 100 };

// .NET names the API path the plural in lower case and the id parameter the entity in lower case plus "Id".
const ticket: EntityDefinition = {
  ...base,
  entity: "Ticket",
  plural: "Tickets",
  apiPath: "tickets",
  idParam: "ticketId",
  operationPrefix: "trackerTickets",
  fields: [name],
};
const workItem: EntityDefinition = {
  ...base,
  entity: "WorkItem",
  plural: "WorkItems",
  apiPath: "workitems",
  idParam: "workitemId",
  operationPrefix: "trackerWorkItems",
  delete: true,
  fields: [
    { name: "title", type: "string", required: true, length: 120 },
    { name: "estimate", type: "int", required: false },
    { name: "cost", type: "decimal", required: false },
    { name: "done", type: "bool", required: true },
    { name: "due", type: "date", required: false },
    { name: "closedAt", type: "datetime", required: false },
    { name: "ticketId", type: "guid", required: false, reference: "Ticket" },
    { name: "notes", type: "string", required: false, length: 500 },
    { name: "email", type: "string", required: false, length: 100 },
  ],
  references: { ticketId: { entity: "Ticket", apiPath: "tickets", idParam: "ticketId", display: "name" } },
};
const note: EntityDefinition = {
  ...base,
  entity: "Note",
  plural: "Notes",
  apiPath: "notes",
  idParam: "noteId",
  operationPrefix: "trackerNotes",
  update: false,
  fields: [{ name: "body", type: "string", required: true, length: 100 }],
};
const entry: EntityDefinition = {
  ...base,
  entity: "Entry",
  plural: "Entrys",
  apiPath: "entrys",
  idParam: "entryId",
  operationPrefix: "trackerEntrys",
  create: false,
  fields: [{ name: "label", type: "string", required: true, length: 100 }],
};
const entities = [ticket, workItem, note, entry];

describe("the screens, against the .NET command line's", () => {
  const written = new Map(entities.flatMap((e) => screenFiles(e).map((f) => [f.path, f.text] as const)));
  if (process.env.EOLENT_WRITE_GOLDEN === "1") {
    for (const [path, text] of written) writeFileSync(join(golden, "dotnet-modules/tracker", path), text);
  }
  const expected = walk(join(golden, "dotnet-modules/tracker"))
    .map((file) => relative(join(golden, "dotnet-modules/tracker"), file))
    .filter((path) => path !== "index.ts");

  it.each(expected)("%s is the same", (path) => {
    expect(written.get(path)).toBe(read(`dotnet-modules/tracker/${path}`));
  });

  it("writes no file the .NET command line does not", () => {
    expect([...written.keys()].sort()).toEqual([...expected].sort());
  });

  it("registers the entities in the module's index.ts", () => {
    const index = entities.reduce((text, e) => registerInModule(text, e), moduleIndex("Tracker"));
    expect(index).toBe(read("dotnet-modules/tracker/index.ts"));
    expect(entities.reduce((text, e) => registerInModule(text, e), index)).toBe(index);
  });

  it("registers the module in src/modules/index.ts", () => {
    const template = webFiles({
      name: "Golden",
      eolentVersion: "0.2.0-alpha.4",
      apiUrl: "http://localhost:5000",
      auth: "oidc",
    }).get("src/modules/index.ts");
    expect(registerModule(template ?? "", "Tracker")).toBe(read("dotnet-modules/index.ts"));
  });
});

describe("the web project, against `dotnet new eolent-web`", () => {
  const written = webFiles({
    name: "Golden",
    eolentVersion: "0.2.0-alpha.4",
    apiUrl: "http://localhost:5000",
    auth: "oidc",
  });
  const expected = walk(join(golden, "dotnet-oidc")).map((file) =>
    relative(join(golden, "dotnet-oidc"), file),
  );

  it.each(expected)("%s is the same", (path) => {
    expect(written.get(path)).toBe(read(`dotnet-oidc/${path}`));
  });

  it("writes no file `dotnet new` does not, but the lock file", () => {
    expect([...written.keys()].filter((path) => path !== lockFile).sort()).toEqual([...expected].sort());
  });
});

describe("the web project with a password sign-in, against `dotnet new eolent-web --auth own`", () => {
  const written = webFiles({
    name: "GoldenOwn",
    eolentVersion: "0.2.0-alpha.4",
    apiUrl: "http://localhost:5000",
    auth: "own",
  });
  const expected = walk(join(golden, "dotnet-own")).map((file) => relative(join(golden, "dotnet-own"), file));

  it.each(expected)("%s is the same", (path) => {
    expect(written.get(path)).toBe(read(`dotnet-own/${path}`));
  });

  it("writes no file `dotnet new` does not, but the lock file", () => {
    expect([...written.keys()].filter((path) => path !== lockFile).sort()).toEqual([...expected].sort());
  });
});
