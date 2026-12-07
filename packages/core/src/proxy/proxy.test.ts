import { describe, expect, it } from "vitest";
import { createProxySession, unknownProxyUser } from "./index.ts";

function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function session(options: { logoutUrl?: string; loginUrl?: string; location?: string } = {}) {
  const visited: string[] = [];
  let clock = 1_000_000;
  const storage = memoryStorage();
  const created = createProxySession({
    loginUrl: options.loginUrl ?? "/login",
    logoutUrl: options.logoutUrl,
    navigate: (url) => {
      visited.push(url);
    },
    storage,
    now: () => clock,
    location: () => options.location ?? "https://app.example.com/widgets?status=active#top",
  });
  return {
    session: created,
    visited,
    storage,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

describe("createProxySession", () => {
  it("never has a token and starts signed in as a person whose name it does not know yet", async () => {
    const { session: s } = session();
    expect(await s.getToken()).toBeUndefined();
    expect(s.getUser()).toEqual(unknownProxyUser);
    expect(s.hasEnded?.()).toBe(false);
    s.setUser({ subject: "p-1", name: "Pat Example" });
    expect(s.getUser()?.name).toBe("Pat Example");
  });

  it("signs in at the login page with the address to come back to, of this origin only", async () => {
    const { session: s, visited } = session();
    await s.signIn();
    await s.signIn("/audit-logs");
    await s.signIn("https://elsewhere.example/steal");
    expect(visited).toEqual([
      "/login?returnTo=%2Fwidgets%3Fstatus%3Dactive%23top",
      "/login?returnTo=%2Faudit-logs",
      "/login?returnTo=%2F",
    ]);
    expect(await s.completeSignIn("https://app.example.com/widgets")).toBeUndefined();
  });

  it("keeps a login page on another origin as an absolute address", async () => {
    const { session: s, visited } = session({ loginUrl: "https://sso.example.com/start?app=erp" });
    await s.signIn("/widgets");
    expect(visited).toEqual(["https://sso.example.com/start?app=erp&returnTo=%2Fwidgets"]);
  });

  it("ends on a refusal and goes to the login page once, however many requests are refused", async () => {
    const { session: s, visited } = session();
    let told = 0;
    s.subscribe(() => {
      told += 1;
    });
    await Promise.all([s.invalidate?.(), s.invalidate?.(), s.invalidate?.()]);
    expect(s.hasEnded?.()).toBe(true);
    expect(s.getUser()).toBeUndefined();
    expect(visited).toHaveLength(1);
    expect(told).toBe(1);
  });

  it("stops redirecting after three lost sessions within 30 seconds, and signIn still goes", async () => {
    const { session: s, visited, advance } = session();
    // A session is usable again after setUser (or a new page load); each loss is one refusal.
    for (let loss = 0; loss < 4; loss++) {
      s.setUser({ subject: "p-1" });
      await s.invalidate?.();
      advance(5_000);
    }
    expect(visited).toHaveLength(3);
    expect(s.hasEnded?.()).toBe(true);

    await s.signIn();
    expect(visited).toHaveLength(4);

    advance(30_000);
    s.setUser({ subject: "p-1" });
    await s.invalidate?.();
    expect(visited).toHaveLength(5);
  });

  it("counts the redirects across the page loads they cause", async () => {
    const storage = memoryStorage();
    const visited: string[] = [];
    for (let load = 0; load < 4; load++) {
      const page = createProxySession({
        loginUrl: "/login",
        navigate: (url) => {
          visited.push(url);
        },
        storage,
        now: () => 1_000_000 + load * 1_000,
        location: () => "https://app.example.com/widgets",
      });
      await page.invalidate?.();
    }
    expect(visited).toHaveLength(3);
  });

  it("signs out at the logout page when there is one, and only forgets the person otherwise", async () => {
    const withLogout = session({ logoutUrl: "/logout" });
    await withLogout.session.signOut();
    expect(withLogout.visited).toEqual(["/logout"]);
    expect(withLogout.session.getUser()).toBeUndefined();
    expect(withLogout.session.hasEnded?.()).toBe(false);

    const without = session();
    await without.session.signOut();
    expect(without.visited).toEqual([]);
    expect(without.session.getUser()).toBeUndefined();
  });
});
