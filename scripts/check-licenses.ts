// The CI licence scan of ADR 0005: every runtime (production) dependency of every workspace package
// must have a licence listed in allowed-licenses.json. Development tools are not redistributed with
// the packages and are not scanned.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";

interface LicensedPackage {
  name: string;
  versions: string[];
}
type ByLicence = Record<string, LicensedPackage[]>;

const allowed = new Set(
  JSON.parse(readFileSync(new URL("../allowed-licenses.json", import.meta.url), "utf8")) as string[],
);

const packages = readdirSync(new URL("../packages/", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map(
    (entry) =>
      (
        JSON.parse(
          readFileSync(new URL(`../packages/${entry.name}/package.json`, import.meta.url), "utf8"),
        ) as { name: string }
      ).name,
  );

// pnpm reports one workspace package at a time; merge the results by licence.
function productionLicences(): ByLicence {
  const merged: ByLicence = {};
  for (const name of packages) {
    const out = execFileSync("pnpm", ["--filter", name, "licenses", "list", "--json", "--prod"], {
      encoding: "utf8",
    }).trim();
    if (!out.startsWith("{")) continue; // pnpm prints a sentence when there are no packages
    for (const [licence, list] of Object.entries(JSON.parse(out) as ByLicence)) {
      (merged[licence] ??= []).push(...list);
    }
  }
  return merged;
}

const outside: string[] = [];
for (const [licence, list] of Object.entries(productionLicences())) {
  if (allowed.has(licence)) continue;
  for (const pkg of list) outside.push(`${pkg.name}@${pkg.versions.join(",")} (${licence})`);
}

if (outside.length > 0) {
  console.error("Runtime dependencies with a licence outside allowed-licenses.json:");
  for (const line of outside) console.error(`  ${line}`);
  process.exit(1);
}

console.log("Licence scan passed: every runtime dependency has an allowed licence.");
