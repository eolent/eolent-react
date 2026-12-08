// Installs the packed tarballs into an empty project, as a consumer would, and checks that their entry points load in Node and type-check with strict settings (plan item P0).
// Usage: node scripts/consumer-smoke.ts <folder with the tarballs>
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const tarballFolder = resolve(process.argv[2] ?? "artifacts");
const tarballs = readdirSync(tarballFolder)
  .filter((name) => name.endsWith(".tgz"))
  .map((name) => join(tarballFolder, name));
const project = mkdtempSync(join(tmpdir(), "eolent-consumer-"));
const run = (command: string, args: string[]) =>
  execFileSync(command, args, { cwd: project, stdio: "inherit" });

writeFileSync(
  join(project, "package.json"),
  JSON.stringify({ name: "consumer", private: true, type: "module" }),
);
run("npm", [
  "install",
  "--no-audit",
  "--no-fund",
  ...tarballs,
  "react@19",
  "react-dom@19",
  "@types/react@19",
  "oidc-client-ts@3",
  "tailwindcss@4",
  "typescript@6",
  // What an implementation of the @eolent/ui contract adds to run the contract tests (@eolent/ui/contract) as its own development dependencies.
  "vitest@5",
  "@testing-library/react@16",
  "@testing-library/dom@10",
]);

mkdirSync(join(project, "src"));
writeFileSync(
  join(project, "src", "index.ts"),
  `import { createClient, ifMatch } from "@eolent/api-client";
import { createModuleRegistry, createTenantContext } from "@eolent/core";
import { AccessProvider, useAccess } from "@eolent/core/react";
import * as oidc from "@eolent/core/oidc";
import * as ui from "@eolent/ui";
import { Shell, I18nProvider } from "@eolent/shell";
import { useList, useChange, createMessageCatalog } from "@eolent/shell/data";
import { createErpClient } from "@eolent/api-client/erp";
import { describeUiContract, tokenVariables } from "@eolent/ui/contract";

export const used = [createClient, ifMatch, createModuleRegistry, createTenantContext, AccessProvider, useAccess, oidc, ui, Shell, I18nProvider, useList, useChange, createMessageCatalog, createErpClient, describeUiContract, tokenVariables];
`,
);
writeFileSync(
  join(project, "tsconfig.json"),
  JSON.stringify({
    compilerOptions: {
      target: "ES2023",
      module: "ESNext",
      moduleResolution: "Bundler",
      jsx: "react-jsx",
      strict: true,
      noEmit: true,
      skipLibCheck: false,
      types: [],
    },
    include: ["src"],
  }),
);
run(join(project, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"]);

// The entry points load in Node (ESM): the JavaScript has no leftover .ts imports and no missing files.
for (const entry of [
  "@eolent/api-client",
  "@eolent/api-client/erp",
  "@eolent/core",
  "@eolent/core/react",
  "@eolent/core/oidc",
  "@eolent/ui",
  "@eolent/shell",
  "@eolent/shell/data",
  "@eolent/web",
]) {
  run("node", [
    "--input-type=module",
    "-e",
    `const m = await import(${JSON.stringify(entry)}); if (Object.keys(m).length === 0) { throw new Error("${entry} exports nothing"); }`,
  ]);
}
console.log("The packed packages install, type-check and load as a consumer sees them.");

// The swap of docs/design-system.md: a company's kit under the name @eolent/ui through the package alias alone, no overrides.
// The screen packages take @eolent/ui as a peer of one Eolent minor, so the application's alias reaches them and there is one copy of the kit;
// a kit versioned in another minor is refused by npm. The kit here is the default one repackaged under another name and version.
const ui = JSON.parse(
  readFileSync(join(project, "node_modules", "@eolent", "ui", "package.json"), "utf8"),
) as {
  version: string;
};
const [major = 0, minor = 0] = ui.version.split(".").map(Number);
const packKit = (version: string) => {
  const folder = join(project, `example-kit-${version}`);
  cpSync(join(project, "node_modules", "@eolent", "ui"), folder, { recursive: true });
  const manifestPath = join(folder, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  writeFileSync(manifestPath, JSON.stringify({ ...manifest, name: "@example/eolent-ui", version }));
  execFileSync("npm", ["pack", "--silent", "--pack-destination", project, folder], { cwd: project });
  return join(project, `example-eolent-ui-${version}.tgz`);
};
const installKit = (tarball: string) =>
  execFileSync("npm", ["install", "--no-audit", "--no-fund", `@eolent/ui@file:${tarball}`], {
    cwd: project,
    stdio: "pipe",
  });

const otherMinor = packKit(`${String(major)}.${String(minor + 1)}.0`);
let refused = false;
try {
  installKit(otherMinor);
} catch (error) {
  const { stderr } = error as { stderr?: Buffer | string };
  const output = stderr === undefined ? "" : stderr.toString();
  if (!output.includes("ERESOLVE")) {
    throw error;
  }
  refused = true;
}
if (!refused) {
  throw new Error(
    "npm installed a kit of another Eolent minor under the screen packages; the peer range of @eolent/ui does not hold",
  );
}

installKit(packKit(`${String(major)}.${String(minor)}.1`));
const swapped = JSON.parse(
  readFileSync(join(project, "node_modules", "@eolent", "ui", "package.json"), "utf8"),
) as {
  name: string;
};
if (swapped.name !== "@example/eolent-ui") {
  throw new Error(`node_modules/@eolent/ui is ${swapped.name}, not the aliased kit`);
}
for (const name of readdirSync(join(project, "node_modules", "@eolent"))) {
  if (existsSync(join(project, "node_modules", "@eolent", name, "node_modules", "@eolent", "ui"))) {
    throw new Error(`@eolent/${name} has its own copy of @eolent/ui, so the alias does not reach it`);
  }
}
run(join(project, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"]);
run("node", ["--input-type=module", "-e", 'await import("@eolent/shell");']);
console.log("The alias alone swaps the kit for every screen package, and a kit of another minor is refused.");
