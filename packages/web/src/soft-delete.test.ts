// The screens of a soft-deleted entity (definition version 2, `softDelete`, hub ADR 0039), against golden/soft-delete:
// EOLENT_WRITE_GOLDEN=1 rewrites it from this package's output, and every change shows in the diff of the files.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const golden = fileURLToPath(new URL("../golden/soft-delete", import.meta.url));

const contract: EntityDefinition = {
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
  softDelete: true,
  search: true,
};
const owned: EntityDefinition = {
  ...contract,
  entity: "Agreement",
  plural: "Agreements",
  apiPath: "agreements",
  idParam: "agreementId",
  operationPrefix: "contractsAgreements",
  owner: { rule: "person", readAllPermission: "ReadAll", writeAllPermission: "WriteAll" },
};

const file = (e: EntityDefinition, path: string): string =>
  screenFiles(e).find((f) => f.path === path)?.text ?? "";

describe("the softDelete flag of a definition", () => {
  it("is read, and needs version 2 and a delete", () => {
    expect(parseDefinition(contract).softDelete).toBe(true);
    expect(() => parseDefinition({ ...contract, definitionVersion: 1 })).toThrow(/definitionVersion 2/);
    expect(() => parseDefinition({ ...contract, delete: false })).toThrow(/needs an entity with a delete/);
    expect(() => parseDefinition({ ...contract, softDelete: "yes" })).toThrow(/true or false/);
  });
});

describe("the page of a soft-deleted entity", () => {
  const page = file(contract, "contract.tsx");

  it("offers Undo to a person who may restore, and asks the others as before", () => {
    expect(page).toContain('permission: "Contracts.Contracts.Restore"');
    expect(page).toContain('label: t("shell.deleted.undo")');
    // The question stays for the person who cannot undo.
    expect(page).toContain('title: t("contracts.contract.remove.title")');
  });

  it("has the Deleted view for a person who may restore or purge, reading filter[deleted]", () => {
    expect(page).toContain('useSoftDeleteAccess("Contracts.Contracts")');
    expect(page).toContain("softDelete.canSeeDeleted ? <DeletedScopeFilter");
    expect(page).toContain('deleted: "true" as const');
    expect(page).toContain("...(showDeleted ? deletedRows.columns : []),");
    expect(page).toContain('"/api/v1/contracts/{contractId}/actions/purge"');
  });

  it("shows the notice of a deleted record opened by its address", () => {
    expect(page).toContain("notFound={(problem, reload) => (");
    expect(page).toContain("<DeletedRecordNotice");
  });

  it("is the page an entity without softDelete gets, when the flag is off", () => {
    const plain = file({ ...contract, softDelete: false }, "contract.tsx");
    expect(plain).not.toContain("Deleted");
    expect(plain).not.toContain("softDelete");
    expect(file({ ...contract, softDelete: undefined } as never, "contract.tsx")).toBe(plain);
  });

  it("says in the remove question that the record can be brought back, in English and Czech", () => {
    const messages = file(contract, "contract.messages.ts");
    expect(messages).toContain("can be restored for a limited time. Undo is offered");
    expect(messages).toContain("po omezenou dobu ho lze obnovit");
    expect(messages).not.toContain("deleted for good");
  });

  it("is tested: Undo, no Undo without Restore, the Deleted view, the notice", () => {
    const test = file(contract, "contract.test.tsx");
    for (const text of [
      "offers Undo after a removal",
      "offers no Undo and no Deleted view",
      "shows the Deleted view",
      "shows a notice with Restore",
    ]) {
      expect(test).toContain(text);
    }
    // The create test already imports ApiError: it is imported once.
    expect(test.match(/import \{ ApiError \}/g)).toHaveLength(1);
    expect(
      file({ ...contract, create: false }, "contract.test.tsx").match(/import \{ ApiError \}/g),
    ).toHaveLength(1);
  });

  it("keeps the owner's choice and adds the Deleted choice beside it", () => {
    const text = file(owned, "agreement.tsx");
    expect(text).toContain("<OwnerScopeFilter value={scope} onChange={setScope} />");
    expect(text).toContain("<DeletedScopeFilter");
    expect(text).toContain("client, mine, userId, showDeleted, deletedRows.changes");
  });
});

describe("the search of a list", () => {
  const referred = {
    ...contract,
    entity: "Note",
    plural: "Notes",
    apiPath: "notes",
    idParam: "noteId",
    operationPrefix: "contractsNotes",
    fields: [{ name: "contractId", type: "guid", required: true, reference: "Contract" }, ...contract.fields],
    references: {
      contractId: {
        entity: "Contract",
        plural: "Contracts",
        apiPath: "contracts",
        idParam: "contractId",
        display: "title",
      },
    },
  } as EntityDefinition;

  it("has a box that asks the list for q, where the definition says the list takes it", () => {
    const page = file(contract, "contract.tsx");
    expect(page).toContain("searchable: true,");
    expect(page).toContain("...(query.q === undefined ? {} : { q: query.q })");
    expect(file(contract, "contract.test.tsx")).toContain("searches the list for what is typed");
    const before = file({ ...contract, search: undefined } as never, "contract.tsx");
    expect(before).not.toContain("searchable: true,");
    expect(before).toContain("query: pageParameters(query, 25),");
    expect(() => parseDefinition({ ...contract, search: "yes" })).toThrow(/true or false/);
  });

  // The page of a record with an owner loads its list with code of its own.
  it.each([
    ["contract.tsx", contract],
    ["agreement.tsx", owned],
  ])("goes to the list from every page that shows the box: %s", (path, entity) => {
    const page = file({ ...entity, search: true }, path);
    expect(page).toContain("searchable: true");
    expect(page).toContain("...(query.q === undefined ? {} : { q: query.q })");
    expect(file({ ...entity, search: false }, path)).not.toContain("query.q === undefined");
  });

  it("is what the picker says more matches by, in the order of the names", () => {
    const picker = file(referred, "contract-picker.tsx");
    expect(picker).toContain("(page.nextCursor ?? null) !== null");
    // A list that says neither a sort nor a filter is not in `lists`: it is then asked without a sort.
    expect(picker).toContain('declared["/api/v1/contracts"]?.sortable.includes("title") === true');
    expect(picker).toContain('...(byName ? { sort: "title" } : {})');
  });
});

describe("golden/soft-delete", () => {
  const written = new Map<string, string>();
  for (const [folder, e] of [
    ["contracts", contract],
    ["owned", owned],
  ] as const)
    for (const f of screenFiles(e)) written.set(`${folder}/${f.path}`, f.text);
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
