// Installs the packed tarballs into an empty project, as a consumer would, and checks that their entry points load in Node and type-check with strict settings (plan item P0).
// Usage: node scripts/consumer-smoke.ts <folder with the tarballs>
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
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
