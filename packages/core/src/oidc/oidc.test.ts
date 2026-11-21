// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createOidcSession } from "./index.ts";
import type { OidcManager, OidcUser } from "./index.ts";

function fake(initial: OidcUser | null) {
  let stored = initial;
  const callbacks: (() => void)[] = [];
  const manager: OidcManager = {
    getUser: () => Promise.resolve(stored),
    signinRedirect: vi.fn(() => Promise.resolve()),
    signinCallback: vi.fn(() => Promise.resolve(stored ?? undefined)),
    signoutRedirect: vi.fn(() => Promise.resolve()),
    removeUser: vi.fn(() => {
      stored = null;
      return Promise.resolve();
    }),
    events: {
      addUserLoaded: (cb) => callbacks.push(cb),
      addUserUnloaded: (cb) => callbacks.push(cb),
      addAccessTokenExpired: (cb) => callbacks.push(cb),
    },
  };
  return {
    manager,
    set: (user: OidcUser | null) => {
      stored = user;
    },
    fire: () => {
      callbacks.forEach((cb) => {
        cb();
      });
    },
  };
}

const options = { authority: "https://idp", clientId: "app", redirectUri: "https://app/cb" };
const user: OidcUser = { access_token: "at", profile: { sub: "u1", name: "Una", email: "u@x" } };

describe("OIDC session", () => {
  it("serves the stored user's token and profile", async () => {
    const { manager } = fake(user);
    const session = createOidcSession({ ...options, manager });
    expect(await session.getToken()).toBe("at");
    expect(session.getUser()).toEqual({ subject: "u1", name: "Una", email: "u@x" });
  });

  it("gives no token for nobody or an expired user", async () => {
    expect(await createOidcSession({ ...options, manager: fake(null).manager }).getToken()).toBeUndefined();
    const expired = createOidcSession({ ...options, manager: fake({ ...user, expired: true }).manager });
    expect(await expired.getToken()).toBeUndefined();
    expect(expired.getUser()).toBeUndefined();
  });

  it("starts a sign-in with the return path as state and completes it", async () => {
    const f = fake({ ...user, url_state: "/widgets" });
    const session = createOidcSession({ ...options, manager: f.manager });
    const listener = vi.fn();
    session.subscribe(listener);
    await session.signIn("/widgets");
    expect(f.manager.signinRedirect).toHaveBeenCalledWith({ state: "/widgets" });
    expect(await session.completeSignIn("https://app/cb?code=1")).toBe("/widgets");
    expect(listener).toHaveBeenCalled();
    expect(session.getUser()?.subject).toBe("u1");
  });

  it("signs out: forgets the user, then goes to the provider", async () => {
    const f = fake(user);
    const session = createOidcSession({ ...options, manager: f.manager });
    await session.getToken();
    await session.signOut();
    expect(session.getUser()).toBeUndefined();
    expect(f.manager.signoutRedirect).toHaveBeenCalled();
  });

  it("refreshes when the library reports a new, expired or removed user", async () => {
    const f = fake(null);
    const session = createOidcSession({ ...options, manager: f.manager });
    const listener = vi.fn();
    session.subscribe(listener);
    await session.getToken();
    f.set(user);
    f.fire();
    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalled();
    });
    expect(session.getUser()?.subject).toBe("u1");
  });
});
