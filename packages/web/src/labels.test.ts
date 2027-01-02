// The labels of a definition: what the screens call an entity and its fields where the names do not read well.
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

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

  it("may not end a string of the generated code", () => {
    expect(() => parseDefinition({ ...definition, pluralLabel: 'Itens "x"' })).toThrow(/pluralLabel/);
  });
});
