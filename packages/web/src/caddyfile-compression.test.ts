// The proxy of the generated web project compresses everything but the API: Caddy changes the ETag of a response it compresses ("…-gzip"),
// and the host refuses that tag when the browser sends it back in If-Match (412), so no record could be changed through the proxy.
import { describe, expect, it } from "vitest";
import { webFiles } from "./template.ts";

describe("the web project's proxy", () => {
  for (const auth of ["oidc", "proxy"] as const) {
    it(`does not compress the API (${auth})`, () => {
      const caddyfile =
        webFiles({
          name: "Tickets",
          eolentVersion: "9.8.7-test.1",
          apiUrl: "http://localhost:5000",
          auth,
        }).get("Caddyfile") ?? "";
      expect(caddyfile).toContain("@compress not path /api/*");
      expect(caddyfile).toMatch(/^\tencode @compress zstd gzip$/m);
      expect(caddyfile).not.toMatch(/^\tencode zstd gzip$/m);
    });
  }
});
