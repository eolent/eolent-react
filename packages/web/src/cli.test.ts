import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli.ts";
import { parseDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";
import { conditional } from "./template.ts";

const definition = {
  definitionVersion: 1,
  module: "Tracker",
  entity: "WorkItem",
  plural: "WorkItems",
  apiPath: "work-items",
  idParam: "workItemId",
  operationPrefix: "trackerWorkItems",
  fields: [{ name: "title", type: "string", required: true, length: 120 }],
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {},
};

describe("eolent-web", () => {
  let folder = "";
  let out = "";
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "eolent-web-"));
    out = "";
    vi.spyOn(process.stdout, "write").mockImplementation((text) => {
      out += String(text);
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const web = (): string => join(folder, "web");
  const run = (...args: string[]): Promise<number> => main([...args, "--web", web()]);

  it("writes a web project once, with .gitignore, and the screens of an entity with the backend's paths", async () => {
    expect(
      await run(
        "add",
        "--name",
        "Tickets",
        "--eolent-version",
        "0.2.0-alpha.4",
        "--api-url",
        "http://localhost:8081",
      ),
    ).toBe(0);
    expect(existsSync(join(web(), ".gitignore"))).toBe(true);
    expect(readFileSync(join(web(), "vite.config.ts"), "utf8")).toContain("http://localhost:8081");
    expect(
      await run(
        "add",
        "--name",
        "Tickets",
        "--eolent-version",
        "0.2.0-alpha.4",
        "--api-url",
        "http://localhost:8081",
      ),
    ).toBe(0);
    writeFileSync(join(folder, "definition.json"), JSON.stringify(definition));
    expect(await run("screens", "--definition", join(folder, "definition.json"), "--json")).toBe(0);
    const page = readFileSync(join(web(), "src/modules/tracker/work-item.tsx"), "utf8");
    expect(page).toContain('"/api/v1/work-items/{workItemId}"');
    expect(page).toContain('operations["trackerWorkItemsGet"]');
    expect(readFileSync(join(web(), "src/modules/index.ts"), "utf8")).toContain(
      "registry.register(trackerModule());",
    );
  });

  it("a repeat skips every file, and a changed file stops the command before anything is written", async () => {
    await run(
      "add",
      "--name",
      "Tickets",
      "--eolent-version",
      "0.2.0-alpha.4",
      "--api-url",
      "http://localhost:8081",
    );
    writeFileSync(join(folder, "definition.json"), JSON.stringify(definition));
    await run("screens", "--definition", join(folder, "definition.json"));
    out = "";
    expect(await run("screens", "--definition", join(folder, "definition.json"), "--json")).toBe(0);
    const repeat = JSON.parse(out) as { steps: { status: string }[] };
    expect(new Set(repeat.steps.map((s) => s.status))).toEqual(new Set(["skipped"]));
    writeFileSync(join(web(), "src/modules/tracker/work-item.messages.ts"), "mine");
    out = "";
    expect(await run("screens", "--definition", join(folder, "definition.json"), "--json")).toBe(1);
    expect((JSON.parse(out) as { error: string }).error).toContain("nothing was written");
  });

  it("a dry run of add refuses a folder of something else, as the run does", async () => {
    mkdirSync(web(), { recursive: true });
    writeFileSync(join(web(), "notes.txt"), "mine");
    expect(
      await run(
        "add",
        "--name",
        "Tickets",
        "--eolent-version",
        "0.2.0-alpha.4",
        "--api-url",
        "http://localhost:8081",
        "--dry-run",
      ),
    ).toBe(1);
    expect(
      await run(
        "add",
        "--name",
        "Tickets",
        "--eolent-version",
        "0.2.0-alpha.4",
        "--api-url",
        "http://localhost:8081",
      ),
    ).toBe(1);
  });

  it("sync writes the description and reports the generation as it went", async () => {
    await run(
      "add",
      "--name",
      "Tickets",
      "--eolent-version",
      "0.2.0-alpha.4",
      "--api-url",
      "http://localhost:8081",
    );
    const description = join(folder, "v1.json");
    writeFileSync(description, '{"openapi":"3.1.0","paths":{}}');
    out = "";
    expect(await run("sync", "--openapi", description, "--dry-run", "--json")).toBe(0);
    expect((JSON.parse(out) as { steps: { status: string }[] }).steps.map((s) => s.status)).toEqual([
      "planned",
      "planned",
    ]);
    expect(await run("sync", "--openapi", description)).toBe(1); // no npm install yet
    mkdirSync(join(web(), "node_modules", "openapi-typescript"), { recursive: true });
    const script = (code: string): void => {
      const manifest = JSON.parse(readFileSync(join(web(), "package.json"), "utf8")) as {
        scripts: Record<string, string>;
      };
      manifest.scripts["api:generate"] = `node -e "${code}"`;
      writeFileSync(join(web(), "package.json"), JSON.stringify(manifest));
    };
    script("process.exit(3)");
    out = "";
    expect(await run("sync", "--openapi", description, "--json")).toBe(1);
    const failed = JSON.parse(out) as { steps: { target: string; status: string }[] };
    expect(failed.steps.map((s) => s.status)).toEqual(["done", "failed"]);
    script("require('fs').writeFileSync('generated.txt','x')");
    out = "";
    expect(await run("sync", "--openapi", description, "--json")).toBe(0);
    expect((JSON.parse(out) as { steps: { status: string }[] }).steps.map((s) => s.status)).toEqual([
      "done",
      "done",
    ]);
    expect(readFileSync(join(web(), "openapi", "v1.json"), "utf8")).toBe('{"openapi":"3.1.0","paths":{}}\n');
    expect(existsSync(join(web(), "generated.txt"))).toBe(true);
    writeFileSync(description, "not json");
    expect(await run("sync", "--openapi", description)).toBe(1);
    writeFileSync(description, '{"title":"not a description"}');
    expect(await run("sync", "--openapi", description)).toBe(1);
    expect(readFileSync(join(web(), "openapi", "v1.json"), "utf8")).toBe('{"openapi":"3.1.0","paths":{}}\n');
  });

  it("names the operations as the backend does, whatever the module's name", () => {
    const kotlin = { ...definition, module: "TimeTracking", operationPrefix: "timeTrackingWorkItems" };
    const page = screenFiles(parseDefinition(kotlin)).find((f) => f.path === "work-item.tsx")?.text ?? "";
    expect(page).toContain('operations["timeTrackingWorkItemsGet"]');
    expect(page).toContain('operations["timeTrackingWorkItemsCreate"]');
    expect(page).not.toContain("timetrackingWorkItems");
    expect(() => parseDefinition({ ...definition, fields: [null] })).toThrow("each field must be an object");
  });

  it("refuses a reference target without its paths or display", () => {
    const refers = {
      ...definition,
      fields: [
        ...definition.fields,
        { name: "ticketId", type: "guid", required: false, reference: "Ticket" },
      ],
      references: { ticketId: { entity: "Ticket", apiPath: "tickets", idParam: "ticketId" } },
    };
    expect(() => parseDefinition(refers)).toThrow("display of references.ticketId must be a camelCase name");
    const typo = {
      ...definition,
      references: {
        ticketID: { entity: "Ticket", apiPath: "tickets", idParam: "ticketId", display: "name" },
      },
    };
    expect(() => parseDefinition(typo)).toThrow("references.ticketID names no field");
    expect(() => parseDefinition({ ...definition, apiPath: 'work-items"; alert(1); "' })).toThrow(
      "apiPath must be lower-case words",
    );
    expect(() => parseDefinition({ ...definition, idParam: "work item" })).toThrow(
      "idParam must be a camelCase name",
    );
  });

  it("refuses a wrong command line with 2 and an invalid definition with 1", async () => {
    expect(await main(["frobnicate"])).toBe(2);
    expect(await main(["add", "--web", web()])).toBe(2);
    expect(
      await run("add", "--name", "my app", "--eolent-version", "1.0.0", "--api-url", "http://localhost:8081"),
    ).toBe(2);
    expect(await run("add", "--name", "Tickets", "--eolent-version", "1")).toBe(2);
    expect(
      await run(
        "add",
        "--name",
        "Tickets",
        "--eolent-version",
        '1.0.0"',
        "--api-url",
        "http://localhost:8081",
      ),
    ).toBe(2);
    expect(() =>
      parseDefinition({
        ...definition,
        fields: [{ name: "title", type: "string", required: true, length: "120" }],
      }),
    ).toThrow("length of title");
    expect(() =>
      parseDefinition({ ...definition, fields: [...definition.fields, definition.fields[0]] }),
    ).toThrow("given twice");
    await run(
      "add",
      "--name",
      "Tickets",
      "--eolent-version",
      "0.2.0-alpha.4",
      "--api-url",
      "http://localhost:8081",
    );
    writeFileSync(
      join(folder, "bad.json"),
      JSON.stringify({ ...definition, fields: [{ name: "count", type: "int", required: true }] }),
    );
    expect(await run("screens", "--definition", join(folder, "bad.json"))).toBe(1);
  });
});

describe("the template's conditional lines", () => {
  const text = [
    "a",
    "#if (AuthOwn)",
    "own",
    "#else",
    "oidc",
    "#endif",
    "  //#if (!AuthOwn)",
    "not own",
    "  //#endif",
    "<!--#if (AuthOwn)-->",
    "md",
    "<!--#endif-->",
    "z",
  ].join("\n");

  it("keeps the branch whose condition holds and drops the directive lines", () => {
    expect(conditional(text, new Set(["AuthOwn"]))).toBe(["a", "own", "md", "z"].join("\n"));
    expect(conditional(text, new Set())).toBe(["a", "oidc", "not own", "z"].join("\n"));
  });

  it("refuses an unbalanced block", () => {
    expect(() => conditional("#if (AuthOwn)\nx", new Set())).toThrow("#if without #endif");
  });
});

describe("definition.schema.json", () => {
  const schema = JSON.parse(readFileSync(new URL("../definition.schema.json", import.meta.url), "utf8")) as {
    required: string[];
    properties: Record<string, unknown>;
  };

  it("describes every property of a definition, all of them required but the optional ones", () => {
    expect(Object.keys(schema.properties).sort()).toEqual(
      [
        ...Object.keys(definition),
        "attachments",
        "bulk",
        "columns",
        "createdAt",
        "display",
        "externalChanges",
        "groups",
        "history",
        "import",
        "importKey",
        "label",
        "lines",
        "listFilters",
        "menu",
        "sameRecordAs",
        "lookup",
        "owner",
        "pluralLabel",
        "search",
        "softDelete",
      ].sort(),
    );
    expect([...schema.required].sort()).toEqual(Object.keys(definition).sort());
  });
});
