// The labels of a definition: what the screens call an entity and its fields where the names do not read well.
import { describe, expect, it } from "vitest";
import schema from "../definition.schema.json" with { type: "json" };
import { parseDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";
import { sectionFiles, sectionsOf } from "./sections.ts";

const definition = {
  definitionVersion: 2,
  module: "Sales",
  entity: "Fornecedor",
  plural: "Fornecedors",
  label: "Fornecedor de itens",
  pluralLabel: "Fornecedores",
  apiPath: "fornecedors",
  idParam: "fornecedorId",
  operationPrefix: "salesFornecedors",
  fields: [
    { name: "nome", type: "string", required: true, length: 100 },
    { name: "cnpj", type: "string", required: false, length: 20, label: "CNPJ" },
  ],
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {},
};

const messages = (json: unknown): string =>
  screenFiles(parseDefinition(json)).find((file) => file.path === "fornecedor.messages.ts")?.text ?? "";

describe("the labels of a definition", () => {
  it("are written in place of the words of the names", () => {
    const text = messages(definition);
    expect(text).toContain('"Fornecedores"');
    expect(text).toContain('"New fornecedor de itens"');
    expect(text).toContain('"CNPJ"');
    expect(text).not.toContain('"Fornecedors"');
    expect(text).not.toContain('"Cnpj"');
  });

  it("write the label for the records together where no plural label is given", () => {
    const text = messages({ ...definition, pluralLabel: undefined });
    expect(text).toContain('"sales.fornecedor.title": "Fornecedor de itens"');
    expect(text).not.toContain('"Fornecedors"');
  });

  it("are refused by the schema as by the check of a definition", () => {
    const pattern = new RegExp(schema.properties.label.pattern, "u");
    for (const text of ["Order", "A", "Itens de venda"]) expect(pattern.test(text)).toBe(true);
    for (const text of ["", " Order", "Order ", "a\tb", 'a"b', "a{b"]) {
      expect(pattern.test(text)).toBe(false);
      expect(() => parseDefinition({ ...definition, label: text })).toThrow(/label/);
    }
  });

  it("are the same for every reference to one entity", () => {
    const target = {
      entity: "Group",
      apiPath: "groups",
      idParam: "groupId",
      display: "name",
      plural: "Groups",
    };
    const field = (name: string) => ({ name, type: "guid", required: false, reference: "Group" });
    const json = {
      ...definition,
      fields: [...definition.fields, field("mainId"), field("otherId")],
      references: { mainId: { ...target, label: "Grupo" }, otherId: target },
    };
    expect(() => parseDefinition(json)).toThrow(/differs/);
  });

  it("take `an` before a vowel, also one that stays a capital", () => {
    const text = messages({
      ...definition,
      fields: [...definition.fields, { name: "ownerId", type: "guid", required: false, reference: "Group" }],
      references: {
        ownerId: {
          entity: "Group",
          label: "IBAN",
          apiPath: "groups",
          idParam: "groupId",
          display: "name",
          plural: "Groups",
        },
      },
    });
    expect(text).toContain('"Find an IBAN"');
  });

  it("are looked up among the controls in a section's test, where the section may have the name of a field", () => {
    const mail = parseDefinition({
      ...definition,
      entity: "Mail",
      plural: "Mails",
      label: "Email",
      pluralLabel: "Emails",
      apiPath: "mails",
      idParam: "mailId",
      fields: [
        { name: "address", type: "string", required: true, length: 100, label: "Email" },
        { name: "fornecedorId", type: "guid", required: true, reference: "Fornecedor" },
      ],
      references: {
        fornecedorId: {
          entity: "Fornecedor",
          apiPath: "fornecedors",
          idParam: "fornecedorId",
          display: "nome",
          plural: "Fornecedors",
        },
      },
    });
    const [section] = sectionsOf(mail, [parseDefinition(definition)]);
    if (section === undefined) throw new Error("no section");
    const test = sectionFiles(section).find((file) => file.path.endsWith(".test.tsx"))?.text ?? "";
    expect(test).toContain('findByLabelText(/^Email/, { selector: "input, select, textarea, button" })');
  });

  it("may not end a string of the generated code", () => {
    expect(() => parseDefinition({ ...definition, pluralLabel: 'Itens "x"' })).toThrow(/pluralLabel/);
  });
});
