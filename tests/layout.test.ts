import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Guards the naming of ADR 0004 until a stricter check exists:
// every workspace package is @eolent/<folder> with a lowercase, hyphen-separated folder name,
// and all packages share one version (lockstep).
const packagesDir = join(import.meta.dirname, "..", "packages");
const folders = readdirSync(packagesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

describe("workspace layout", () => {
  it("has at least one package", () => {
    expect(folders.length).toBeGreaterThan(0);
  });

  it.each(folders)("package %s is named @eolent/<folder> and has a src folder", (folder) => {
    const manifestPath = join(packagesDir, folder, "package.json");
    expect(existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as { name: string };
    expect(folder).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
    expect(manifest.name).toBe(`@eolent/${folder}`);
    expect(existsSync(join(packagesDir, folder, "src"))).toBe(true);
  });

  it("uses one version for every package", () => {
    const versions = new Set(
      folders.map(
        (folder) =>
          (JSON.parse(readFileSync(join(packagesDir, folder, "package.json"), "utf8")) as { version: string })
            .version,
      ),
    );
    expect(versions.size).toBe(1);
  });
});
