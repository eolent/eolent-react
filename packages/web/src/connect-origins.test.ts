// The outside origins a web project's screens may call from the browser (hub ADR 0022): WEB_CONNECT_ORIGINS, checked by scripts/start-web.sh and added to connect-src of the
// Content-Security-Policy in the Caddyfile. The script runs here with a stand-in for caddy that prints what the policy would get.
import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { webFiles } from "./template.ts";

const auths = ["oidc", "own", "proxy"] as const;
const filesOf = (auth: (typeof auths)[number]): Map<string, string> =>
  webFiles({ name: "Tickets", eolentVersion: "9.8.7-test.1", apiUrl: "http://localhost:5000", auth });

const work = mkdtempSync(join(tmpdir(), "start-web-"));
afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});
const script = join(work, "start-web.sh");
writeFileSync(script, filesOf("oidc").get("scripts/start-web.sh") ?? "");
const bin = join(work, "bin");
spawnSync("mkdir", [bin]);
writeFileSync(join(bin, "caddy"), '#!/bin/sh\nprintf "[%s]" "$EOLENT_CONNECT_EXTRA"\n');
chmodSync(join(bin, "caddy"), 0o755);

const start = (
  origins: string | undefined,
  extra?: string,
): { status: number | null; out: string; err: string } => {
  const env: Record<string, string> = { PATH: `${bin}:${process.env.PATH ?? ""}` };
  if (origins !== undefined) env.WEB_CONNECT_ORIGINS = origins;
  if (extra !== undefined) env.EOLENT_CONNECT_EXTRA = extra;
  const result = spawnSync("sh", [script], { env, encoding: "utf8" });
  return { status: result.status, out: result.stdout, err: result.stderr };
};

describe("the outside origins of the web image", () => {
  it("adds nothing when none are set, and ignores a value given for the policy directly", () => {
    expect(start(undefined)).toMatchObject({ status: 0, out: "[]" });
    expect(start("", "*")).toMatchObject({ status: 0, out: "[]" });
  });

  it("adds each origin after a space", () => {
    expect(start("https://maps.example.com  https://files.example.com:8443")).toMatchObject({
      status: 0,
      out: "[ https://maps.example.com https://files.example.com:8443]",
    });
    expect(start("http://localhost:9000").out).toBe("[ http://localhost:9000]");
  });

  it.each([
    "*",
    "https://*.example.com",
    "https://maps.example.com/v1",
    "http://maps.example.com",
    "maps.example.com",
    "https://a.example;",
    "'unsafe-eval'",
  ])("refuses %s and does not start", (origin) => {
    const result = start(origin);
    expect(result.status).toBe(1);
    expect(result.out).toBe("");
    expect(result.err).toContain("WEB_CONNECT_ORIGINS");
  });

  it.each(auths)(
    "the %s Caddyfile adds the checked origins to connect-src only, and the Dockerfile starts through the script",
    (auth) => {
      const files = filesOf(auth);
      const caddyfile = files.get("Caddyfile") ?? "";
      const policy = caddyfile.split("\n").find((line) => line.includes("Content-Security-Policy")) ?? "";
      expect(policy.match(/\{\$EOLENT_CONNECT_EXTRA\}/g)).toHaveLength(1);
      expect(policy).toMatch(/connect-src 'self'[^;]*\{\$EOLENT_CONNECT_EXTRA\};/);
      // Empty, the policy reads as before: `connect-src 'self';` or `connect-src 'self' <issuer>;`.
      expect(policy.replace("{$EOLENT_CONNECT_EXTRA}", "")).toContain(
        auth === "oidc" ? "connect-src 'self' {$AUTHENTICATION_AUTHORITY};" : "connect-src 'self';",
      );
      expect(files.get("Dockerfile")).toContain('CMD ["/bin/sh", "/usr/local/bin/start-web.sh"]');
    },
  );
});
