// `externalChanges` (hub spec/api-conventions.md section 8): the screens of an imported entity say that changes made in the
// other application are not shown.
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles, typedSample } from "./screens.ts";
import { sectionFiles, sectionNames, sectionsOf } from "./sections.ts";

const product: EntityDefinition = {
  definitionVersion: 2,
  module: "Sales",
  entity: "Product",
  plural: "Products",
  apiPath: "products",
  idParam: "productId",
  operationPrefix: "salesProducts",
  fields: [{ name: "name", type: "string", required: true, length: 100 }],
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {},
};

const page = (definition: EntityDefinition): string =>
  screenFiles(parseDefinition(definition)).find((file) => file.path.endsWith("product.tsx"))?.text ?? "";

describe("externalChanges", () => {
  it("is passed to the list page and the record section, and nothing changes without it", () => {
    const without = page(product);
    const withIt = page({ ...product, externalChanges: true });
    expect(without).not.toContain("externalChanges");
    expect(withIt).toContain("    externalChanges: true,\n");
    expect(withIt).toContain("      externalChanges\n    />");
    expect(withIt.replace("    externalChanges: true,\n", "").replace("      externalChanges\n", "")).toBe(
      without,
    );
  });

  it("must be true or false", () => {
    expect(() => parseDefinition({ ...product, externalChanges: "yes" })).toThrow("externalChanges");
  });
});

describe("the generated tests", () => {
  it("type words that fit a short field", () => {
    const short = {
      ...product,
      fields: [{ name: "name", type: "string" as const, required: true, length: 3 }],
    };
    const text =
      screenFiles(parseDefinition(short)).find((file) => file.path.endsWith("product.test.tsx"))?.text ?? "";
    expect(text).toContain('value: "Edi"');
    expect(text).not.toMatch(/value: "(First|Hello|Edited)"/);
  });
});

describe("a read-only field", () => {
  const stamped: EntityDefinition = {
    ...product,
    createdAt: false,
    fields: [...product.fields, { name: "registeredOn", type: "date", required: false, readOnly: true }],
  };

  it("is listed and shown on the record, and is not on a form", () => {
    const text = page(stamped);
    expect(text).toContain(
      '{ name: "registeredOn", label: t("sales.product.field.registeredOn"), type: "date", display: "date", readOnly: true },',
    );
    expect(text).toContain('id: "registeredOn"');
    expect(text).toContain("useProductSpecs().filter((spec) => spec.readOnly !== true);");
    expect(text).not.toContain("registeredOn: ");
    const test = screenFiles(parseDefinition(stamped)).find((file) => file.path.endsWith("product.test.tsx"));
    expect(test?.text).not.toContain("/^Registered on/");
  });

  it("leaves out the Created column where the records have no createdAt", () => {
    const text = page(stamped);
    expect(text).not.toContain('id: "createdAt"');
    expect(text).not.toContain("useDate");
  });

  it("must be true or false", () => {
    expect(() => parseDefinition({ ...product, createdAt: "no" })).toThrow("createdAt");
    expect(() => parseDefinition({ ...product, createdAt: false, delete: true, softDelete: true })).toThrow(
      "softDelete needs records with createdAt",
    );
    expect(() =>
      parseDefinition({
        ...product,
        fields: [{ name: "name", type: "string", required: true, readOnly: 1 }],
      }),
    ).toThrow("readOnly");
  });
});

describe("a list without filters", () => {
  const line = (listFilters?: boolean): EntityDefinition => ({
    ...product,
    entity: "Line",
    plural: "Lines",
    apiPath: "lines",
    idParam: "lineId",
    operationPrefix: "salesLines",
    fields: [{ name: "productId", type: "guid", required: true, reference: "Product" }],
    ...(listFilters === undefined ? {} : { listFilters }),
  });

  it("puts no section of those records under the record they refer to", () => {
    expect(sectionsOf(product, [line()])).toHaveLength(1);
    expect(sectionsOf(product, [line(false)])).toHaveLength(0);
  });
});

describe("a reference to an entity of another module", () => {
  const referring = (module?: string): EntityDefinition => ({
    ...product,
    fields: [...product.fields, { name: "groupId", type: "guid", required: true, reference: "Group" }],
    references: {
      groupId: {
        entity: "Group",
        plural: "Groups",
        apiPath: "groups",
        idParam: "groupId",
        display: "name",
        ...(module === undefined ? {} : { module }),
      },
    },
  });
  const all = (definition: EntityDefinition): string =>
    screenFiles(parseDefinition(definition))
      .map((file) => file.text)
      .join("\n");

  it("asks for the Read permission of that module", () => {
    const own = all(referring());
    const other = all(referring("Catalog"));
    expect(own).toContain("Sales.Groups.Read");
    expect(other).toContain("Catalog.Groups.Read");
    expect(other).not.toContain("Sales.Groups.Read");
    expect(other.replaceAll("Catalog.Groups.Read", "Sales.Groups.Read")).toBe(own);
  });

  it("takes a PascalCase module name", () => {
    expect(() => parseDefinition(referring('x"); alert(1); ("'))).toThrow("module of references.groupId");
  });
});

describe("a moment in a list", () => {
  it("is written for the reader's culture, and a page without one asks for no such hook", () => {
    const text = page({
      ...product,
      fields: [...product.fields, { name: "soldAt", type: "datetime", required: false }],
    });
    expect(text).toContain("const dateTime = useDateTime();");
    expect(text).toContain("cell: (product) => dateTime(textOf(product.soldAt)),");
    expect(page(product)).not.toContain("useDateTime");
  });
});

describe("sameRecordAs", () => {
  const sale: EntityDefinition = {
    ...product,
    entity: "Sale",
    plural: "Sales",
    apiPath: "sales",
    idParam: "saleId",
    operationPrefix: "salesSales",
  };
  const order: EntityDefinition = {
    ...sale,
    entity: "Order",
    plural: "Orders",
    apiPath: "orders",
    idParam: "orderId",
    operationPrefix: "salesOrders",
    sameRecordAs: ["Sale"],
  };
  const line: EntityDefinition = {
    ...product,
    entity: "Line",
    plural: "Lines",
    apiPath: "lines",
    idParam: "lineId",
    operationPrefix: "salesLines",
    fields: [
      { name: "saleId", type: "guid", required: true, reference: "Sale" },
      { name: "name", type: "string", required: true, length: 100 },
    ],
    references: {
      saleId: { entity: "Sale", plural: "Sales", apiPath: "sales", idParam: "saleId", display: "id" },
    },
  };
  const parsed = { sale: parseDefinition(sale), order: parseDefinition(order), line: parseDefinition(line) };
  const all = Object.values(parsed);

  it("puts the sections of the referred entity under the record that is it", () => {
    const parents = sectionsOf(parsed.line, all).map((s) => `${s.parent.entity} ${s.field.name}`);
    expect(parents).toEqual(["Sale saleId", "Order saleId"]);
    expect(sectionsOf(parsed.order, all).map((s) => s.child.entity)).toEqual(["Line"]);
  });

  it("names the sections apart when a child refers to the record and to one that is the same record", () => {
    const both = parseDefinition({
      ...line,
      fields: [...line.fields, { name: "orderId", type: "guid", required: false, reference: "Order" }],
      references: {
        ...line.references,
        orderId: { entity: "Order", plural: "Orders", apiPath: "orders", idParam: "orderId", display: "id" },
      },
    });
    const files = sectionsOf(both, [parsed.sale, parsed.order, both]).map((s) => sectionNames(s).file);
    expect(new Set(files).size).toBe(files.length);
  });

  it("shows a reference that has a name before the other columns of a section", () => {
    const wide = parseDefinition({
      ...line,
      fields: [
        ...line.fields,
        { name: "quantity", type: "int", required: true },
        { name: "price", type: "decimal", required: true },
        { name: "note", type: "string", required: false, length: 100 },
        { name: "productId", type: "guid", required: false, reference: "Product" },
      ],
      display: "name",
      references: {
        ...line.references,
        productId: {
          entity: "Product",
          plural: "Products",
          apiPath: "products",
          idParam: "productId",
          display: "name",
        },
      },
    });
    const [section] = sectionsOf(wide, [parsed.sale, wide]);
    const text = section === undefined ? "" : (sectionFiles(section)[0]?.text ?? "");
    const heads = [...text.matchAll(/<TableHead>\{t\("sales\.line\.field\.(\w+)"\)\}/g)].map((m) => m[1]);
    expect(heads).toEqual(["name", "productId", "quantity", "price"]);
  });

  it("changes nothing without it", () => {
    const own = parseDefinition({ ...order, sameRecordAs: [] });
    const found = sectionsOf(parsed.line, [parsed.sale, own, parsed.line]);
    expect(found.map((s) => s.parent.entity)).toEqual(["Sale"]);
  });

  it("must be a list of entity names", () => {
    expect(() => parseDefinition({ ...order, sameRecordAs: "Sale" })).toThrow("sameRecordAs");
  });
});

describe("the e-mail a generated test types", () => {
  it.each([100, 18, 17, 6, 5])("fits a field of %i characters and is an address to the form", (length) => {
    const typed = typedSample({ name: "email", type: "string", required: true, length });
    expect(typed.length).toBeLessThanOrEqual(length);
    // The rule of the shell's forms (`emailPattern` in packages/shell/src/forms.tsx).
    expect(typed).toMatch(/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/);
  });
});

describe("columns", () => {
  const two: EntityDefinition = {
    ...product,
    fields: [...product.fields, { name: "kind", type: "string", required: true, length: 20 }],
  };
  const listed = (columns: readonly string[]): string => page(parseDefinition({ ...two, columns }));
  const ids = (text: string): string[] => [...text.matchAll(/\bid: "([A-Za-z]+)",/g)].map((m) => m[1] ?? "");

  it("says the columns after the display field, in its order, and where Created stands", () => {
    const [first, second] = two.fields.map((f) => f.name);
    expect(ids(listed(["createdAt", second ?? ""]))).toEqual([first, "createdAt", second]);
    expect(ids(listed([]))).toEqual([first]);
    expect(listed([])).not.toContain("useDate");
  });

  it("names fields and createdAt, each once", () => {
    expect(() => listed(["colour"])).toThrow("columns");
    expect(() => listed(["createdAt", "createdAt"])).toThrow("columns");
    expect(() => parseDefinition({ ...two, createdAt: false, columns: ["createdAt"] })).toThrow(
      "do not carry",
    );
    const long = two.fields.map((f) => (f.name === "kind" ? { ...f, long: true } : f));
    expect(() => parseDefinition({ ...two, fields: long, columns: ["kind"] })).toThrow("no columns");
  });
});

describe("the generated test of a search box", () => {
  it("imports what it uses where the entity is read-only and refers to nothing", () => {
    const files = screenFiles(parseDefinition({ ...product, search: true, create: false, update: false }));
    const test = files.find((file) => file.path.endsWith("product.test.tsx"))?.text ?? "";
    expect(test).toContain("cleanup, fireEvent, render, screen, waitFor");
  });
});
