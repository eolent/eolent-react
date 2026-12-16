// The web project tells an open page that a new version was deployed (hub plan new-version-prompt, V2): the proxy revalidates what names the build and keeps the hashed files,
// the build writes the id into the bundle and into version.json, and the page hands the id to the shell.
import { describe, expect, it } from "vitest";
import { webFiles } from "./template.ts";

const options = { name: "Tickets", eolentVersion: "9.8.7-test.1", apiUrl: "http://localhost:5000" } as const;

describe("the new version notice of the web project", () => {
  for (const auth of ["oidc", "proxy", "own"] as const) {
    const files = webFiles({ ...options, auth });
    const text = (path: string): string => files.get(path) ?? "";

    it(`revalidates everything but /assets/ and keeps the hashed files (${auth})`, () => {
      const caddyfile = text("Caddyfile");
      expect(caddyfile).toMatch(/^\t\t@hashed path \/assets\/\*$/m);
      expect(caddyfile).toMatch(/^\t\t@revalidate not path \/assets\/\*$/m);
      expect(caddyfile).toMatch(/^\t\theader @revalidate Cache-Control "no-cache"$/m);
      expect(caddyfile).toMatch(/^\t\theader @hashed Cache-Control "public, max-age=31536000, immutable"$/m);
      // Only the static handler: the API handler sets no cache header of its own.
      const api = caddyfile.slice(caddyfile.indexOf("handle @api"), caddyfile.indexOf("handle @health"));
      expect(api).not.toContain("Cache-Control");
    });

    it(`writes the build id into the bundle and version.json, and passes it to the shell (${auth})`, () => {
      const config = text("vite.config.ts");
      expect(config).toContain("__EOLENT_BUILD_ID__: JSON.stringify(id)");
      expect(config).toContain('fileName: "version.json"');
      expect(config).toContain("EOLENT_BUILD_ID");
      expect(config).toContain("GITHUB_SHA");
      expect(text("src/vite-env.d.ts")).toContain("declare const __EOLENT_BUILD_ID__: string;");
      expect(text("src/App.tsx")).toContain("versionCheck={{ current: __EOLENT_BUILD_ID__ }}");
    });
  }
});
