// Takes a newer OpenAPI description for @eolent/api-client: from a file (the golden file of eolent-dotnet, samples/minimal/openapi.v1.json) or from a running backend's /openapi/v1.json URL.
//   node scripts/refresh-api-spec.ts <path or URL>
import { readFileSync, writeFileSync } from "node:fs";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/refresh-api-spec.ts <path or URL of an OpenAPI 3.1 description>");
  process.exit(2);
}

const text = /^https?:\/\//.test(source) ? await (await fetch(source)).text() : readFileSync(source, "utf8");
const description = JSON.parse(text) as { openapi?: string };
if (!description.openapi?.startsWith("3.1")) {
  console.error("That is not an OpenAPI 3.1 description.");
  process.exit(1);
}

writeFileSync(
  new URL("../packages/api-client/openapi/v1.json", import.meta.url),
  `${JSON.stringify(description, null, 2)}\n`,
);
console.log("packages/api-client/openapi/v1.json written. Run: pnpm api:generate");
