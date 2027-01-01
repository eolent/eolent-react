// `eolent-web import` on a web project whose screens were written while the entity had no import.
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli.ts";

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
const withImport = { ...contract, import: true };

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
const added = ["contract.tsx", "contract.test.tsx", "contract.import.tsx", "contract.import.test.tsx"];

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "eolent-import-"));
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

describe("import", () => {
  it("brings the screens to what an entity with an import gets, and a repeat changes nothing", async () => {
    expect(await run("import", "--definition", definition("Contract", withImport))).toBe(0);

    const fresh = join(root, "fresh");
    cpSync(web, fresh, { recursive: true });
    for (const file of added) rmSync(join(fresh, "src", "modules", "contracts", file), { force: true });
    expect(
      await main(["screens", "--definition", definition("Contract", withImport), "--web", fresh, "--json"]),
    ).toBe(0);
    for (const file of added)
      expect(read(file)).toBe(readFileSync(join(fresh, "src", "modules", "contracts", file), "utf8"));

    const page = read("contract.tsx");
    expect(await run("import", "--definition", definition("Contract", withImport))).toBe(0);
    expect(read("contract.tsx")).toBe(page);
  });

  it("keeps the section of a child and a line of your own", async () => {
    await run("screens", "--definition", definition("Note", note));
    writeFileSync(module("contract.tsx"), "// ours\n" + read("contract.tsx"));

    expect(await run("import", "--definition", definition("Contract", withImport))).toBe(0);

    const page = read("contract.tsx");
    expect(page.startsWith("// ours\n")).toBe(true);
    expect(page).toContain("useContractImport");
    expect(page).toContain("<ContractNotes contractId={contract.id} />");
  });

  it("names a page changed where the button goes, and writes nothing", async () => {
    writeFileSync(
      module("contract.tsx"),
      read("contract.tsx").replace(
        "getRowId: (contract) => contract.id,",
        "getRowId: (contract) => contract.ours,",
      ),
    );
    const page = read("contract.tsx");
    output.length = 0;

    expect(await run("import", "--definition", definition("Contract", withImport))).toBe(3);

    expect(output.join("")).toContain("contract.tsx");
    expect(output.join("")).toContain("add it by hand");
    expect(read("contract.tsx")).toBe(page);
    expect(existsSync(module("contract.import.tsx"))).toBe(false);
  });

  it("does not bring back a button that a person took away", async () => {
    await run("import", "--definition", definition("Contract", withImport));
    const without = read("contract.tsx")
      .replace("    importRows,\n", "")
      .replace("  const importRows = useContractImport();\n", "");
    writeFileSync(module("contract.tsx"), without);

    expect(await run("import", "--definition", definition("Contract", withImport))).toBe(0);

    expect(read("contract.tsx")).toBe(without);
  });

  it("skips an entity without screens and refuses a definition without an import", async () => {
    expect(await run("import", "--definition", definition("Note", { ...note, import: true }))).toBe(0);
    expect(existsSync(module("note.import.tsx"))).toBe(false);
    expect(await run("import", "--definition", definition("Contract", contract))).toBe(1);
  });
});
