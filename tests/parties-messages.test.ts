import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMessageCatalog } from "../packages/shell/src/data.tsx";
import { partiesMessages } from "../packages/parties/src/messages.ts";

const source = join(import.meta.dirname, "..", "packages", "parties", "src");

describe("the texts of the Parties screens", () => {
  it("have English and Czech under the prefix of the module for every key the screens use, and the same keys in both languages", () => {
    const catalog = createMessageCatalog();
    catalog.register("parties", partiesMessages);
    const en = Object.keys(partiesMessages.en ?? {}).sort();
    const cs = Object.keys(partiesMessages.cs ?? {}).sort();
    expect(cs).toEqual(en);
    const code = readdirSync(source)
      .filter((file) => /\.tsx?$/.test(file) && !file.endsWith(".test.tsx"))
      .map((file) => readFileSync(join(source, file), "utf8"))
      .join("\n");
    const used = [...code.matchAll(/\bt\(\s*"(parties\.[A-Za-z.]+)"/g)].map((match) => match[1] ?? "");
    expect(used.length).toBeGreaterThan(40);
    expect(used.filter((key) => !en.includes(key))).toEqual([]);
    // The keys the screens build from a state, a kind or an address type.
    for (const key of [
      "parties.status.active",
      "parties.status.deactivated",
      "parties.kind.legalEntity",
      "parties.kind.naturalPerson",
      "parties.addressType.registeredOffice",
      "parties.addressType.postal",
      "parties.addressType.delivery",
      "parties.addressType.other",
    ]) {
      expect(en).toContain(key);
    }
  });
});
