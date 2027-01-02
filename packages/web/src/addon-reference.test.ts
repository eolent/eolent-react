// A field that names an add-on's record (`ref=Parties.Company`, `ref=Invoicing.Product` of the command lines): the screens
// read it through the add-on's API, by what the definition says of the target.
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const definition = {
  definitionVersion: 2,
  module: "Sales",
  entity: "Deal",
  plural: "Deals",
  apiPath: "deals",
  idParam: "dealId",
  operationPrefix: "salesDeals",
  fields: [
    { name: "title", type: "string", required: true, length: 100 },
    { name: "companyId", type: "guid", required: true, reference: "Company" },
    { name: "productId", type: "guid", required: false, reference: "Product" },
  ],
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {
    companyId: {
      entity: "Company",
      module: "Parties",
      plural: "Companies",
      apiPath: "companies",
      idParam: "companyId",
      display: "name",
    },
    productId: {
      entity: "Product",
      module: "Invoicing",
      plural: "Products",
      apiPath: "products",
      idParam: "productId",
      display: "name",
      readPermission: "Invoicing.Catalog.Read",
      page: false,
      whole: true,
    },
  },
};

const files = new Map(screenFiles(parseDefinition(definition)).map((f) => [f.path, f.text]));
const file = (path: string): string => files.get(path) ?? "";

describe("a reference to an add-on's record", () => {
  it("is read with the add-on's permission", () => {
    expect(file("deal.tsx")).toContain('usePermission("Parties.Companies.Read")');
    expect(file("deal.tsx")).toContain('usePermission("Invoicing.Catalog.Read")');
    expect(file("product-picker.tsx")).toContain('usePermission("Invoicing.Catalog.Read")');
    expect([...files.values()].join("")).not.toContain("Invoicing.Products.Read");
  });

  it("links to the record's page only where the target has one", () => {
    expect(file("deal.tsx")).toContain('base="/companies"');
    expect(file("deal.tsx")).not.toContain('"/products"');
    expect(file("deal.tsx")).toContain("productNames(textOf(deal.productId))");
    expect(file("deal.test.tsx")).not.toContain('"/products/');
  });

  it("searches a list that answers every row among the names it got", () => {
    expect(file("product-picker.tsx")).toContain('client.get("/api/v1/products", { signal })');
    expect(file("product-picker.tsx")).not.toContain("limit:");
    expect(file("product-names.ts")).not.toContain("byIds");
    expect(file("company-picker.tsx")).toContain("limit: matches");
  });

  it("refuses a permission that is not one", () => {
    const wrong = structuredClone(definition);
    wrong.references.productId.readPermission = 'Catalog"';
    expect(() => parseDefinition(wrong)).toThrow("readPermission of references.productId");
  });
});
