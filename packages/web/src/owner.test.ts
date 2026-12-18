import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { ownersFile } from "./owner.ts";
import { moduleIndex, registerInModule, screenFiles } from "./screens.ts";

const contract = (rule: "person" | "department"): EntityDefinition => ({
  definitionVersion: 2,
  module: "Contracts",
  entity: "Contract",
  plural: "Contracts",
  apiPath: "contracts",
  idParam: "contractId",
  operationPrefix: "contractsContracts",
  fields: [
    { name: "title", type: "string", required: true, length: 120 },
    // A backend that wrote the department as a plain field before the owner block existed.
    ...(rule === "department" ? [{ name: "departmentId", type: "guid" as const, required: false }] : []),
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
  owner: { rule, readAllPermission: "ReadAll", writeAllPermission: "WriteAll" },
});

const file = (e: EntityDefinition, path: string): string =>
  screenFiles(e).find((f) => f.path === path)?.text ?? "";

describe("the owner block of a definition", () => {
  it("reads both rules and keeps the block", () => {
    expect(parseDefinition(contract("person")).owner?.rule).toBe("person");
    expect(parseDefinition(contract("department")).owner?.readAllPermission).toBe("ReadAll");
  });

  it.each([
    ["a rule that is not known", { rule: "team", readAllPermission: "ReadAll" }],
    ["no ReadAll permission", { rule: "person" }],
    ["a permission that is not a PascalCase name", { rule: "person", readAllPermission: "read all" }],
    ["a property it does not know", { rule: "person", readAllPermission: "ReadAll", extra: 1 }],
  ])("refuses %s", (_, owner) => {
    expect(() => parseDefinition({ ...contract("person"), owner })).toThrow(/owner/);
  });

  it("needs definition version 2 and a plain owner column", () => {
    expect(() => parseDefinition({ ...contract("person"), definitionVersion: 1 })).toThrow(
      /definitionVersion 2/,
    );
    expect(() =>
      parseDefinition({
        ...contract("person"),
        fields: [
          { name: "title", type: "string", required: true, length: 10 },
          { name: "ownerUserId", type: "guid", required: true },
        ],
      }),
    ).toThrow(/ownerUserId/);
  });
});

describe("the screens of a person-owned entity", () => {
  const page = file(contract("person"), "contract.tsx");

  it("writes the owner column, the Mine and All choice for ReadAll and the owner read-only", () => {
    expect(page).toContain('id: "ownerUserId"');
    expect(page).toContain('usePermission("Contracts.Contracts.ReadAll")');
    expect(page).toContain("useAccess()?.userId");
    expect(page).toContain("<OwnerScopeFilter");
    expect(page).toContain('readOnly: true, labelField: "ownerUserIdName"');
    expect(page).toContain("readUserName(client");
    expect(page).toContain('import { readUserName, useUserNames, useUserNamesReader } from "./owners.tsx";');
  });

  it("never sends the owner and leaves it out of the new form", () => {
    expect(page).not.toMatch(/ownerUserId: as/);
    expect(page).toContain("useContractSpecs(true)");
  });

  it("names the owner in English and in Czech, and writes the shared owners file", () => {
    const messages = file(contract("person"), "contract.messages.ts");
    expect(messages).toContain('"contracts.contract.field.ownerUserId": "Owner"');
    expect(messages).toContain('"contracts.contract.field.ownerUserId": "Vlastník"');
    expect(file(contract("person"), "owners.tsx")).toBe(ownersFile());
  });

  it("tests what it writes", () => {
    const test = file(contract("person"), "contract.test.tsx");
    expect(test).toContain("function pageAs(");
    expect(test).toContain('"GET /api/v1/users/{userId}"');
    expect(test).toContain('name: "Mine"');
    expect(test).toContain('expect("ownerUserId" in first.body).toBe(false);');
  });
});

describe("the screens of a department-owned entity", () => {
  const page = file(contract("department"), "contract.tsx");

  it("takes the department out of the plain fields and gives it a picker", () => {
    expect(page).toContain("<OwnerSelect {...field} options={options} pickOnly={creating} />");
    expect(page).toContain('usePermission("Contracts.Contracts.WriteAll")');
    expect(page).toContain("departmentId: asText,");
    expect(page).toContain('departmentId: "text",');
    // One department field in the specs: the picker's.
    expect(page.match(/name: "departmentId"/g)).toHaveLength(1);
  });

  it("offers Mine and All only for ReadAll and cuts the rows by the caller's departments", () => {
    expect(page).toContain('usePermission("Contracts.Contracts.ReadAll")');
    expect(page).toContain("mineIds.has(textOf(contract.departmentId))");
    expect(page).toContain("deps: [client, mine, mineKey]");
    expect(page).toContain("toolbar: canChoose ?");
  });

  it("shows the department by its name in the list and the record", () => {
    expect(page).toContain("departments.nameOf(textOf(contract.departmentId))");
    expect(page).toContain("departmentIdName");
    expect(page).toContain("readDepartmentName(client");
  });

  it("tests the picker, the choice and the giving away", () => {
    const test = file(contract("department"), "contract.test.tsx");
    expect(test).toContain('"GET /api/v1/me/departments"');
    expect(test).toContain("Contracts.Contracts.WriteAll");
    expect(test).toContain('expect(first.body.departmentId).toBe("44444444-4444-4444-8444-444444444444");');
  });
});

describe("an entity that is not owned", () => {
  it("is written with no owner part", () => {
    const e = Object.fromEntries(
      Object.entries(contract("person")).filter(([name]) => name !== "owner"),
    ) as unknown as EntityDefinition;
    expect(screenFiles(e).some((f) => f.path === "owners.tsx")).toBe(false);
    expect(file(e, "contract.tsx")).not.toMatch(/Owner|owners\.tsx|ReadAll/);
  });

  it("registers like any other", () => {
    expect(registerInModule(moduleIndex("Contracts"), contract("person"))).toContain("contractMessages");
  });
});
