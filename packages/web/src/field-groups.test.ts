// The groups of a definition (version 2): the specs carry the group's title, the texts have it in both cultures.
import { describe, expect, it } from "vitest";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const customer: EntityDefinition = {
  definitionVersion: 2,
  module: "Sales",
  entity: "Customer",
  plural: "Customers",
  apiPath: "customers",
  idParam: "customerId",
  operationPrefix: "salesCustomers",
  fields: [
    { name: "street", type: "string", required: false, length: 100 },
    { name: "name", type: "string", required: true, length: 100 },
    { name: "city", type: "string", required: false, length: 100 },
  ],
  groups: [{ name: "address", title: { en: "Address", cs: "Adresa" }, fields: ["street", "city"] }],
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {},
};
const file = (e: EntityDefinition, path: string): string =>
  screenFiles(e).find((f) => f.path === path)?.text ?? "";

describe("the groups of a definition", () => {
  it("gives the specs of a group its title, after the specs in no group", () => {
    const page = file(parseDefinition(customer), "customer.tsx");

    const at = (field: string): number => page.indexOf(`{ name: "${field}", label:`);
    expect(at("name")).toBeLessThan(at("street"));
    expect(at("street")).toBeLessThan(at("city"));
    expect(page.match(/group: t\("sales\.customer\.group\.address"\)/g)).toHaveLength(2);
  });

  it("writes the titles in both cultures", () => {
    const messages = file(customer, "customer.messages.ts");

    expect(messages).toContain('"sales.customer.group.address": "Address"');
    expect(messages).toContain('"sales.customer.group.address": "Adresa"');
  });

  it("changes nothing without groups", () => {
    const { groups, ...plain } = customer;
    expect(groups).toHaveLength(1);
    expect(file(plain, "customer.tsx")).not.toContain("group");
  });

  it.each([
    [{ name: "a", title: { en: "A" }, fields: ["nothing"] }, /names no field nothing/],
    [{ name: "a", title: {}, fields: ["name"] }, /title of the group a/],
    [{ name: "A b", title: { en: "A" }, fields: ["name"] }, /camelCase/],
    [{ name: "a", title: { en: "A" }, fields: [] }, /list its fields/],
  ])("refuses a group that cannot work: %j", (group, message) => {
    expect(() => parseDefinition({ ...customer, groups: [group] })).toThrow(message);
  });

  it("refuses two groups with one title in one language", () => {
    const two = (first: object, second: object) => ({
      ...customer,
      groups: [
        { name: "address", title: first, fields: ["street"] },
        { name: "place", title: second, fields: ["city"] },
      ],
    });
    expect(() => parseDefinition(two({ en: "Address" }, { en: "Address" }))).toThrow(
      /two groups have the title "Address" \(en\)/,
    );
    expect(() =>
      parseDefinition(two({ en: "Address", cs: "Adresa" }, { en: "Place", cs: "Adresa" })),
    ).toThrow(/two groups have the title "Adresa" \(cs\)/);
    expect(() => parseDefinition(two({ en: "Address" }, { en: "Place" }))).not.toThrow();
  });
});
