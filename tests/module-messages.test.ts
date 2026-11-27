import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { identityMessages } from "../packages/identity/src/messages.ts";
import { invoicingMessages } from "../packages/invoicing/src/messages.ts";
import { partiesMessages } from "../packages/parties/src/messages.ts";
import { tenantsMessages } from "../packages/tenants/src/messages.ts";
import { auditMessages } from "../packages/audit/src/messages.ts";
import { createMessageCatalog } from "../packages/shell/src/data.tsx";

// The screens of a module use only keys of their own prefix, and every key exists in English and in Czech with the same set of keys.
const modules = [
  {
    name: "parties",
    messages: partiesMessages,
    dynamic: [
      "status.active",
      "status.deactivated",
      "kind.legalEntity",
      "kind.naturalPerson",
      "addressType.registeredOffice",
      "addressType.postal",
      "addressType.delivery",
      "addressType.other",
    ],
  },
  { name: "invoicing", messages: invoicingMessages, dynamic: ["status.active", "status.deactivated"] },
  {
    name: "identity",
    messages: identityMessages,
    dynamic: ["status.invited", "status.active", "status.disabled"],
  },
  { name: "tenants", messages: tenantsMessages, dynamic: ["status.active", "status.suspended"] },
  {
    name: "audit",
    messages: auditMessages,
    dynamic: [
      "outcome.succeeded",
      "outcome.denied",
      "kind.create",
      "kind.update",
      "kind.delete",
      "kind.restore",
      "kind.action",
      "kind.read",
      "kind.tenantSwitch",
    ],
  },
] as const;

describe.each(modules)("the texts of the $name screens", ({ name, messages, dynamic }) => {
  it("have English and Czech under the prefix of the module for every key the screens use, and the same keys in both languages", () => {
    const catalog = createMessageCatalog();
    catalog.register(name, messages);
    const en = Object.keys(messages.en ?? {}).sort();
    const cs = Object.keys(messages.cs ?? {}).sort();
    expect(cs).toEqual(en);
    const folder = join(import.meta.dirname, "..", "packages", name, "src");
    const code = readdirSync(folder)
      .filter(
        (file) =>
          /\.tsx?$/.test(file) &&
          !file.endsWith(".test.tsx") &&
          file !== "messages.ts" &&
          file !== "module.ts",
      )
      .map((file) => readFileSync(join(folder, file), "utf8"))
      .join("\n");
    const used = [...code.matchAll(new RegExp(`"(${name}\\.[A-Za-z.]+)"`, "g"))].map(
      (match) => match[1] ?? "",
    );
    expect(used.length).toBeGreaterThan(30);
    expect(used.filter((key) => !en.includes(key))).toEqual([]);
    const labels = [
      ...readFileSync(join(folder, "module.ts"), "utf8").matchAll(/label: "([A-Za-z.]+)"/g),
    ].map((match) => match[1] ?? "");
    expect(labels.length).toBeGreaterThan(0);
    expect(labels.filter((key) => !en.includes(key))).toEqual([]);
    for (const key of dynamic) {
      expect(en).toContain(`${name}.${key}`);
    }
  });
});
