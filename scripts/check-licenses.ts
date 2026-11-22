// The CI licence scan of ADR 0005: every runtime (production) dependency of every workspace package and application
// must have a licence listed in allowed-licenses.json. Development tools are not redistributed with
// the packages and are not scanned.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { type ByLicence, mergeLicences, outsideAllowed, parsePnpmLicences } from "./licences.ts";

const allowed = new Set(
  JSON.parse(readFileSync(new URL("../allowed-licenses.json", import.meta.url), "utf8")) as string[],
);

// packages/* are the published packages; apps/* are the applications (the sample), whose runtime dependencies are scanned too.
const packages = ["packages", "apps"].flatMap((folder) =>
  existsSync(new URL(`../${folder}/`, import.meta.url))
    ? readdirSync(new URL(`../${folder}/`, import.meta.url), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(
          (entry) =>
            (
              JSON.parse(
                readFileSync(new URL(`../${folder}/${entry.name}/package.json`, import.meta.url), "utf8"),
              ) as { name: string }
            ).name,
        )
    : [],
);

// pnpm reports one workspace package at a time; merge the results by licence.
const merged: ByLicence = {};
for (const name of packages) {
  const output = execFileSync("pnpm", ["--filter", name, "licenses", "list", "--json", "--prod"], {
    encoding: "utf8",
  });
  mergeLicences(merged, parsePnpmLicences(output));
}

const outside = outsideAllowed(merged, allowed);
if (outside.length > 0) {
  console.error("Runtime dependencies with a licence outside allowed-licenses.json:");
  for (const line of outside) console.error(`  ${line}`);
  process.exit(1);
}

console.log(
  `Licence scan passed: ${String(packages.length)} package(s), every runtime dependency has an allowed licence.`,
);
