// Entities without a text field: the definition's `display` says what names a row, the key or `id` (the entity's word and
// a short id). The screens of a module with both against golden/textless/sales.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition, ReferenceTargetDefinition } from "./definition.ts";
import { moduleIndex, registerInModule, screenFiles } from "./screens.ts";
import { registerSection, sectionFiles, sectionsOf } from "./sections.ts";

const base = {
  definitionVersion: 2 as const,
  module: "Sales",
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
};

const target = (
  entity: string,
  plural: string,
  display: string,
): ReferenceTargetDefinition & { readonly plural: string } => ({
  entity,
  plural,
  apiPath: plural.toLowerCase(),
  idParam: `${entity.toLowerCase()}Id`,
  display,
});

const names = (entity: string, plural: string) => ({
  entity,
  plural,
  apiPath: plural.toLowerCase(),
  idParam: `${entity.toLowerCase()}Id`,
  operationPrefix: `sales${plural}`,
});

const product: EntityDefinition = {
  ...base,
  ...names("Product", "Products"),
  fields: [{ name: "name", type: "string", required: true, length: 100 }],
};

// Named by its key, and it refers to an entity with a text field.
const order: EntityDefinition = {
  ...base,
  ...names("Order", "Orders"),
  display: "number",
  owner: { rule: "person", readAllPermission: "ReadAll" },
  fields: [
    { name: "number", type: "int", required: true },
    { name: "orderedOn", type: "date", required: false },
    { name: "productId", type: "guid", required: false, reference: "Product" },
  ],
  references: { productId: target("Product", "Products", "name") },
};

// Neither a text nor a key: named by a short id. It refers to the two kinds above.
const orderLine: EntityDefinition = {
  ...base,
  ...names("OrderLine", "OrderLines"),
  display: "id",
  fields: [
    { name: "quantity", type: "decimal", required: true },
    { name: "orderId", type: "guid", required: true, reference: "Order" },
    { name: "productId", type: "guid", required: true, reference: "Product" },
  ],
  references: {
    orderId: target("Order", "Orders", "number"),
    productId: target("Product", "Products", "name"),
  },
};

// It refers to the one named by a short id.
const delivery: EntityDefinition = {
  ...base,
  ...names("Delivery", "Deliveries"),
  fields: [
    { name: "carrier", type: "string", required: true, length: 100 },
    { name: "orderLineId", type: "guid", required: true, reference: "OrderLine" },
  ],
  references: { orderLineId: target("OrderLine", "OrderLines", "id") },
};

const all = [product, order, orderLine, delivery];

const written = new Map<string, string>();
for (const e of all) for (const f of screenFiles(e)) written.set(f.path, f.text);
for (const [parent, child] of [
  [order, orderLine],
  [orderLine, delivery],
] as const) {
  for (const section of sectionsOf(child, all).filter((s) => s.parent === parent)) {
    for (const f of sectionFiles(section)) written.set(f.path, f.text);
    const page = `${parent === order ? "order" : "order-line"}.tsx`;
    written.set(page, registerSection(written.get(page) ?? "", section));
  }
}
written.set(
  "index.ts",
  all.reduce((t, e) => registerInModule(t, e), moduleIndex("Sales")),
);

const golden = fileURLToPath(new URL("../golden/textless/sales", import.meta.url));
const read = (path: string): string => readFileSync(join(golden, path), "utf8");

describe("the screens of entities without a text field, against golden/textless", () => {
  if (process.env.EOLENT_WRITE_GOLDEN === "1") {
    for (const [path, text] of written) writeFileSync(join(golden, path), text);
  }

  it.each(readdirSync(golden))("%s is the same", (path) => {
    expect(written.get(path)).toBe(read(path));
  });

  it("writes no other file", () => {
    expect([...written.keys()].sort()).toEqual(readdirSync(golden).sort());
  });

  it("names a row by its key in the list and the title", () => {
    const page = written.get("order.tsx") ?? "";
    expect(page).toContain("title={(order) => textOf(order.number)}");
    expect(page).toContain("{textOf(order.number)}");
  });

  it("names a row by the entity's word and a short id, also in an export, and where another record links it", () => {
    const short = (record: string): string => `\`\${t("sales.orderLine.one")} \${${record}.id.slice(-8)}\``;
    const page = written.get("order-line.tsx") ?? "";
    expect(page).toContain(`title={(orderLine) => ${short("orderLine")}}`);
    expect(page).toContain(`value: (orderLine) => ${short("orderLine")},`);
    expect(written.get("order-line-picker.tsx")).toContain(`name: ${short("record")}`);
    expect(written.get("delivery.tsx")).toContain(short("found"));
    // The load of the open delivery names the line it refers to, so its component needs `t`.
    expect(written.get("delivery.tsx")).toMatch(/function DeliveryDetail[^\n]*\n {2}const t = useT\(\);/);
    expect(written.get("order-line-names.ts")).toContain(short("record"));
    expect(written.get("delivery.messages.ts")).toContain('"sales.orderLine.one": "Order line"');
  });

  it("names a row whose key is a reference by the record it refers to", () => {
    const stock: EntityDefinition = {
      ...base,
      ...names("Stock", "Stocks"),
      display: "productId",
      fields: [{ name: "productId", type: "guid", required: true, reference: "Product" }],
      references: { productId: target("Product", "Products", "name") },
    };
    const files = screenFiles(stock);
    const page = files.find((f) => f.path === "stock.tsx")?.text ?? "";
    expect(page).toContain("{productNames(textOf(stock.productId))}");
    expect(page).toContain("title={(stock) => stock.productIdName ?? textOf(stock.productId)}");
    expect(page).toContain("exportNames: { productId: productNamesReader }");
    // Under the product, where the key would read the same in every row, a short id names it.
    const [section] = sectionsOf(stock, [product]);
    expect(section).toBeDefined();
    if (section === undefined) return;
    expect(sectionFiles(section)[0]?.text).toContain('{`${t("sales.stock.one")} ${stock.id.slice(-8)}`}');
    expect(files.find((f) => f.path === "stock.messages.ts")?.text).toContain('"sales.stock.one": "Stock"');
  });

  it("reads a definition with display, and refuses one that names no field", () => {
    for (const e of all) expect(parseDefinition({ ...e })).toEqual(e);
    expect(() => parseDefinition({ ...orderLine, display: "code" })).toThrow("display code is not a field");
    expect(() => parseDefinition({ ...orderLine, display: "Id" })).toThrow(
      "display must be a camelCase name",
    );
    expect(() => parseDefinition({ ...orderLine, display: undefined })).toThrow("has no text field");
  });
});
