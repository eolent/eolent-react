// Takes a newer OpenAPI description for @eolent/api-client: from a file (the golden file of eolent-dotnet, samples/minimal/openapi.v1.json) or from a running backend's /openapi/v1.json URL.
//   node scripts/refresh-api-spec.ts <path or URL> [erp]
// Without the second argument it takes the default description (openapi/v1.json, the sample's); with `erp` the sales-invoicing host's (openapi/erp.v1.json, samples/erp/openapi.v1.json of eolent-dotnet).
import { readFileSync, writeFileSync } from "node:fs";

const source = process.argv[2];
const target = process.argv[3] === "erp" ? "erp.v1.json" : "v1.json";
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

// Written as it came (after the check that it is OpenAPI 3.1), so the copy equals the golden file byte for byte.
writeFileSync(new URL(`../packages/api-client/openapi/${target}`, import.meta.url), text);
console.log(`packages/api-client/openapi/${target} written. Run: pnpm api:generate`);
