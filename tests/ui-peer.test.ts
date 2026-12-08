// The screen packages take @eolent/ui as a peer, so an application swaps the kit with its package alias alone (docs/design-system.md).
// The peer range is the minor of @eolent/ui: a company's kit is versioned after the Eolent minor it implements, and npm refuses a kit of another minor.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

interface PackageJson {
  version: string;
  private?: boolean;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const root = join(import.meta.dirname, "..");
const read = (folder: string) =>
  JSON.parse(readFileSync(join(root, folder, "package.json"), "utf8")) as PackageJson;

// Frozen copies of the add-ons (scripts/check-frozen-copies.sh): their own repositories hold the same rule.
const frozen = new Set(["parties", "invoicing"]);

const [major = 0, minor = 0] = read("packages/ui").version.split(".").map(Number);
const range = `>=${String(major)}.${String(minor)}.0-alpha.0 <${String(major)}.${String(minor + 1)}.0`;

const usesUi = (json: PackageJson) =>
  [json.dependencies, json.peerDependencies, json.devDependencies].some(
    (deps) => deps?.["@eolent/ui"] !== undefined,
  );

const screenPackages = readdirSync(join(root, "packages"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== "ui" && !frozen.has(entry.name))
  .map((entry) => ({ name: entry.name, json: read(join("packages", entry.name)) }))
  .filter(({ json }) => json.private !== true && usesUi(json));

describe("@eolent/ui is a peer of the screen packages", () => {
  it("finds the screen packages", () => {
    expect(screenPackages.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["audit", "identity", "shell", "tenants"]),
    );
  });

  it.each(screenPackages.map(({ name, json }) => [name, json] as const))(
    "%s takes it as a peer of the current minor and not as a dependency",
    (_name, json) => {
      expect(json.dependencies?.["@eolent/ui"]).toBeUndefined();
      expect(json.peerDependencies?.["@eolent/ui"]).toBe(range);
      expect(json.devDependencies?.["@eolent/ui"]).toBe("workspace:*");
    },
  );
});
