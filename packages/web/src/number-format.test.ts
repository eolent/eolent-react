// How a definition says a number is written (`scale`, `grouping`) and that an entity stays out of the menu.
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import { moduleIndex, registerInModule, screenFiles } from "./screens.ts";

const order = {
  definitionVersion: 2,
  module: "Sales",
  entity: "Order",
  plural: "Orders",
  apiPath: "orders",
  idParam: "orderId",
  operationPrefix: "order",
  create: false,
  update: false,
  delete: false,
  deletePermission: "Delete",
  fields: [
    { name: "title", type: "string", required: true },
    { name: "number", type: "int", required: true, grouping: false },
    { name: "amount", type: "decimal", required: true, scale: 2 },
  ],
  references: {},
};

const page = () =>
  screenFiles(parseDefinition(order))
    .map((file) => file.text)
    .join("\n");

describe("numbers of a definition", () => {
  it("writes the places of an amount in the list and on the record", () => {
    expect(page()).toContain('{ name: "amount", label: "", display: "number", decimals: 2 }');
    expect(page()).toContain('display: "number", decimals: 2');
  });

  it("writes a number people use without grouping", () => {
    expect(page()).toContain('display: "number", grouping: false');
  });

  it("refuses them where they mean nothing", () => {
    const withField = (field: object) => ({ ...order, fields: [order.fields[0], field] });
    expect(() => parseDefinition(withField({ name: "n", type: "int", required: true, scale: 2 }))).toThrow(
      /on a decimal only/,
    );
    expect(() =>
      parseDefinition(withField({ name: "n", type: "decimal", required: true, grouping: false })),
    ).toThrow(/int or long only/);
  });

  it("leaves an entity out of the menu and keeps its page", () => {
    const index = registerInModule(moduleIndex("Sales"), parseDefinition({ ...order, menu: false }));
    expect(index).not.toContain("sales.menu.orders");
    expect(index).toContain('path: "/orders"');
    expect(registerInModule(moduleIndex("Sales"), parseDefinition(order))).toContain("sales.menu.orders");
  });
});
