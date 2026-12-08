// The web project behind a proxy (`--auth proxy`, hub guide "Using your company's sign-in and permission services"): the proxy signs people in
// and adds the token, so the project has the identity module's screens but no OIDC client, sends the browser's cookies and leaves the sign-in to
// the proxy's login page. There is no golden file of another command line for it yet; these are its properties.
import { describe, expect, it } from "vitest";
import { webFiles } from "./template.ts";

const files = webFiles({
  name: "Tickets",
  eolentVersion: "9.8.7-test.1",
  apiUrl: "http://localhost:5000",
  auth: "proxy",
});
const text = (path: string): string => {
  const value = files.get(path);
  if (value === undefined) throw new Error(`no ${path}`);
  return value;
};

describe("the web project behind a proxy", () => {
  it("leaves no template condition in any file", () => {
    const directive = /^\s*(?:#|\/\/#|<!--#)(if|elseif|else|endif)\b/m;
    expect([...files].filter(([, content]) => directive.test(content)).map(([path]) => path)).toEqual([]);
  });

  it("signs in through the proxy session, sends the cookies, and ends the session on a refusal", () => {
    const app = text("src/App.tsx");
    expect(app).toContain('import { createProxySession } from "@eolent/core/proxy";');
    // `||`, not `??`: the Dockerfile turns a build argument that was left out into an empty value.
    expect(app).toContain('loginUrl: import.meta.env.VITE_LOGIN_URL || "/login"');
    expect(app).toContain('logoutUrl: import.meta.env.VITE_LOGOUT_URL || "/logout"');
    expect(app).toContain('credentials: "include"');
    // A refusal of the first call is shown and then sends the browser to the proxy's login page; a later one ends the session at once.
    expect(app).toContain("if (ready.current) {\n          void invalidate();");
    expect(app).toContain(
      "if (error instanceof ApiError && error.status === 401) {\n            void invalidate();",
    );
    expect(app).not.toContain("createOidcSession");
    expect(app).not.toContain("completeOnce");
    expect(app).toContain("IdentityClientProvider");
  });

  it("has the identity module's screens and no OIDC client", () => {
    const manifest = JSON.parse(text("package.json")) as { dependencies: Record<string, string> };
    expect(manifest.dependencies["@eolent/identity"]).toBe("9.8.7-test.1");
    expect(manifest.dependencies["oidc-client-ts"]).toBeUndefined();
    expect(text("src/modules/index.ts")).toContain("identityModule()");
    expect(files.has("src/session.ts")).toBe(false);
  });

  it("is built and served without an identity provider's settings", () => {
    expect(text(".env.example")).toContain("#VITE_LOGIN_URL=/login");
    expect(text("src/vite-env.d.ts")).toContain("readonly VITE_LOGOUT_URL?: string;");
    const dockerfile = text("Dockerfile");
    expect(dockerfile).toContain("ARG VITE_LOGIN_URL");
    expect(dockerfile).not.toContain("VITE_AUTHORITY");
    expect(text("Caddyfile")).not.toContain("AUTHENTICATION_AUTHORITY");
    expect(text("README.md")).toContain("--auth proxy");
  });
});
