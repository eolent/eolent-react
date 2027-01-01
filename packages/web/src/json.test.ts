// A JSON field (the backend's `json` type): a JSON text area on the forms, formatted on the record page, no column of a list, never the name of a row.
import { describe, expect, it } from "vitest";
import { displayOf, parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const product: EntityDefinition = {
  definitionVersion: 2,
  module: "Library",
  entity: "Product",
  plural: "Products",
  apiPath: "products",
  idParam: "productId",
  operationPrefix: "libraryProducts",
  fields: [
    { name: "attributes", type: "json", required: true, length: 5000 },
    { name: "title", type: "string", required: false, length: 120 },
    { name: "extra", type: "json", required: false },
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
};
const files = screenFiles(parseDefinition(product));
const page = files.find((f) => f.path === "product.tsx")?.text ?? "";

describe("a JSON field in a definition", () => {
  it("is not what names a row", () => {
    expect(displayOf(parseDefinition(product)).name).toBe("title");
    expect(() => parseDefinition({ ...product, display: "attributes" })).toThrow(
      /display names attributes, a JSON field/,
    );
  });

  it("is a JSON field on the forms, with the length of the definition or the default", () => {
    expect(page).toContain(`type: "json", required: true, maxLength: 5000`);
    expect(page).toContain(`label: t("library.product.field.extra"), type: "json", maxLength: 20000`);
  });

  it("is sent as an object and read back as text by the kit, not by fields.ts", () => {
    expect(page).toContain(
      `import { Fields, FormActions, jsonOrNull, jsonText, useValidation } from "@eolent/shell/forms";`,
    );
    expect(page).toContain("attributes: jsonOrNull,");
    expect(page).toContain(
      "({ ...valuesOfRecord(product, kinds), attributes: jsonText(product.attributes), extra: jsonText(product.extra) }),",
    );
    expect(page).toContain(`const kinds = {\n  title: "text",\n} as const;`);
    expect(page).not.toMatch(/import \{[^}]*jsonOrNull[^}]*\} from "\.\.\/fields\.ts"/);
  });

  it("is created, and not read back as text, where a record cannot be updated", () => {
    const created = screenFiles(parseDefinition({ ...product, update: false }));
    const text = created.find((f) => f.path === "product.tsx")?.text ?? "";
    expect(text).toContain("attributes: jsonOrNull,");
    expect(text).not.toContain("jsonText");
  });

  it("is read in a read-only box, which the tests of the read view allow", () => {
    const tests = files.find((f) => f.path === "product.test.tsx")?.text ?? "";
    expect(tests).toContain(`textarea:not([readonly])`);
  });

  it("is no column of the list, and an export says it left it out", () => {
    expect(page).not.toContain(`id: "attributes"`);
    expect(page).toContain(
      `exportLeftOut: [t("library.product.field.attributes"), t("library.product.field.extra")],`,
    );
  });
});
