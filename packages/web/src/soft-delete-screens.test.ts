// `eolent-web soft-delete` on a web project whose screens were written while the delete was for good.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { format, resolveConfig } from "prettier";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli.ts";
import { merge } from "./merge.ts";

const contract = {
  definitionVersion: 2,
  module: "Contracts",
  entity: "Contract",
  plural: "Contracts",
  apiPath: "contracts",
  idParam: "contractId",
  operationPrefix: "contractsContracts",
  fields: [{ name: "title", type: "string", required: true, length: 120 }],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
};
const note = {
  ...contract,
  entity: "Note",
  plural: "Notes",
  apiPath: "notes",
  idParam: "noteId",
  operationPrefix: "contractsNotes",
  fields: [
    { name: "text", type: "string", required: true, length: 300 },
    { name: "contractId", type: "guid", required: true, reference: "Contract" },
  ],
  references: {
    contractId: {
      entity: "Contract",
      plural: "Contracts",
      apiPath: "contracts",
      idParam: "contractId",
      display: "title",
    },
  },
};

let root: string;
let web: string;
let output: string[];

const run = async (...words: string[]): Promise<number> => main([...words, "--web", web, "--json"]);
const definition = (name: string, value: object): string => {
  const path = join(root, `${name}.json`);
  writeFileSync(path, JSON.stringify(value));
  return path;
};
const module = (file: string): string => join(web, "src", "modules", "contracts", file);
const read = (file: string): string => readFileSync(module(file), "utf8");

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "eolent-soft-"));
  web = join(root, "web");
  output = [];
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    output.push(String(text));
    return true;
  });
  expect(
    await run(
      "add",
      "--name",
      "Octo",
      "--eolent-version",
      "0.2.0-alpha.20",
      "--api-url",
      "http://localhost:5000",
    ),
  ).toBe(0);
  expect(await run("screens", "--definition", definition("Contract", contract))).toBe(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

describe("soft-delete", () => {
  it("brings the screens to what a soft entity gets, and a repeat changes nothing", async () => {
    const soft = definition("Contract", { ...contract, softDelete: true });
    expect(read("contract.messages.ts")).toContain("deleted for good");

    expect(await run("soft-delete", "--definition", soft)).toBe(0);

    const fresh = join(root, "fresh");
    cpSync(web, fresh, { recursive: true });
    for (const file of ["contract.tsx", "contract.messages.ts", "contract.test.tsx"])
      rmSync(join(fresh, "src", "modules", "contracts", file));
    expect(await main(["screens", "--definition", soft, "--web", fresh, "--json"])).toBe(0);
    for (const file of ["contract.tsx", "contract.messages.ts", "contract.test.tsx"])
      expect(read(file)).toBe(readFileSync(join(fresh, "src", "modules", "contracts", file), "utf8"));
    expect(read("contract.messages.ts")).not.toContain("deleted for good");
    expect(read("contract.messages.ts")).toContain("can be restored for a limited time. Undo is offered");

    const page = read("contract.tsx");
    expect(await run("soft-delete", "--definition", soft)).toBe(0);
    expect(read("contract.tsx")).toBe(page);
  });

  it("keeps a section under the record, a button of the list and a line of your own", async () => {
    output.length = 0;
    await run("screens", "--definition", definition("Note", note));
    expect(output.join("")).toContain(`"ok": true`);
    expect(
      await run(
        "collection-action",
        "--definition",
        definition("Contract", contract),
        "--verb",
        "Refresh",
        "--route",
        "refresh",
      ),
    ).toBe(0);
    writeFileSync(module("contract.tsx"), "// ours\n" + read("contract.tsx"));
    writeFileSync(
      module("contract.messages.ts"),
      read("contract.messages.ts").replace('"Load more"', '"More"'),
    );

    expect(
      await run("soft-delete", "--definition", definition("Contract", { ...contract, softDelete: true })),
    ).toBe(0);

    const page = read("contract.tsx");
    expect(page.startsWith("// ours\n")).toBe(true);
    expect(page).toContain("<ContractNotes contractId={contract.id} />");
    expect(page).toContain('"/api/v1/contracts/actions/refresh"');
    expect(page).toContain('permission: "Contracts.Contracts.Restore"');
    expect(page).toContain("CollectionAction");
    expect(read("contract.messages.ts")).toContain('"More"');
    expect(read("contract.messages.ts")).not.toContain("deleted for good");
  });

  it("converts the section of a child, which then offers Undo to a person who may restore", async () => {
    await run("screens", "--definition", definition("Note", note));
    expect(read("contract-notes.tsx")).not.toContain("actions/restore");

    expect(await run("soft-delete", "--definition", definition("Note", { ...note, softDelete: true }))).toBe(
      0,
    );

    const section = read("contract-notes.tsx");
    expect(section).toContain('usePermission("Contracts.Notes.Restore")');
    expect(section).toContain('label: t("shell.deleted.undo")');
    expect(section).toContain('"/api/v1/notes/{noteId}/actions/restore"');
    // A restore that failed is not reported to the parent's page as a change.
    expect(section).toMatch(
      /\.then\(\(done\) => \{[^}]*if \(done !== undefined\) \{\s*props\.onRemoved\(\);/,
    );
    const config = await resolveConfig(join(process.cwd(), "packages/web/src/merge.ts"));
    expect(await format(section, { ...config, parser: "typescript" })).toBe(section);
  });

  it("corrects the question and lists the page that it cannot change", async () => {
    writeFileSync(module("contract.tsx"), read("contract.tsx").replaceAll("useAppClient", "useOurClient"));
    output.length = 0;

    expect(
      await run("soft-delete", "--definition", definition("Contract", { ...contract, softDelete: true })),
    ).toBe(3);

    expect(output.join("")).toContain("move it to the soft delete by hand");
    expect(read("contract.messages.ts")).not.toContain("deleted for good");
  });

  it("lists a page that asks for Restore and has lost its Undo", async () => {
    const soft = definition("Contract", { ...contract, softDelete: true });
    expect(await run("soft-delete", "--definition", soft)).toBe(0);
    const edited = read("contract.tsx").replace('t("shell.deleted.undo")', '"Back"');
    writeFileSync(module("contract.tsx"), edited);
    output.length = 0;

    expect(await run("soft-delete", "--definition", soft)).toBe(3);

    expect(output.join("")).toContain("offers no Undo after a removal");
    expect(read("contract.tsx")).toBe(edited);
  });

  it("names a definition beside it that cannot be read, and does the rest", async () => {
    const soft = definition("Contract", { ...contract, softDelete: true });
    writeFileSync(join(root, "Broken.json"), "{");
    output.length = 0;

    expect(await run("soft-delete", "--definition", soft)).toBe(3);

    expect(output.join("")).toContain("Broken.json");
    expect(read("contract.messages.ts")).not.toContain("deleted for good");
  });

  it("refuses a definition that says nothing of a soft delete", async () => {
    expect(await run("soft-delete", "--definition", definition("Contract", contract))).toBe(1);
  });
});

describe("merge", () => {
  const base = "a\nb\nc\nd\ne";

  it("applies a change to an edited file", () => {
    expect(merge(base, "a\nB\nc\nd\ne", "a\nb\nc\nd\nmine\ne")).toBe("a\nB\nc\nd\nmine\ne");
    expect(merge(base, "a\nB\nc\nd\ne", "a\nB\nc\nd\ne")).toBe("a\nB\nc\nd\ne");
  });

  it("keeps a name out of an import that was taken out by hand", () => {
    const line = (names: string): string => `import { ${names} } from "x";`;
    expect(merge(line("a, b, c"), line("a, b, c, d"), line("a, c, e"))).toBe(line("a, c, d, e"));
  });

  it("does not guess where both changed the same lines", () => {
    expect(merge(base, "a\nB\nc\nd\ne", "a\nmine\nc\nd\ne")).toBeUndefined();
  });
});
