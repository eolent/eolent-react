import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli.ts";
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
    expect(await run("add", "--name", "Tickets", "--eolent-version", "0.2.0-alpha.4")).toBe(0);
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
    await run("add", "--name", "Tickets", "--eolent-version", "0.2.0-alpha.4");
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

  it("refuses a wrong command line with 2 and an invalid definition with 1", async () => {
    expect(await main(["frobnicate"])).toBe(2);
    expect(await main(["add", "--web", web()])).toBe(2);
    await run("add", "--name", "Tickets", "--eolent-version", "0.2.0-alpha.4");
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

  it("describes every property of a definition, all of them required", () => {
    expect(Object.keys(schema.properties).sort()).toEqual(Object.keys(definition).sort());
    expect([...schema.required].sort()).toEqual(Object.keys(definition).sort());
  });
});
