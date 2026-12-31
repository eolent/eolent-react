// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { AuthProvider, useAuthUser } from "../react/index.tsx";
import { createOidcSession } from "./index.ts";
import type { OidcManager, OidcUser } from "./index.ts";

function fake(initial: OidcUser | null) {
  let stored = initial;
  const callbacks: (() => void)[] = [];
  const manager: OidcManager = {
    getUser: () => Promise.resolve(stored),
    signinRedirect: vi.fn(() => Promise.resolve()),
    signinCallback: vi.fn(() => Promise.resolve(stored ?? undefined)),
    removeUser: vi.fn(() => {
      stored = null;
      return Promise.resolve();
    }),
    signoutRedirect: vi.fn(() => {
      stored = null;
      return Promise.resolve();
    }),
    events: {
      addUserLoaded: (cb) => callbacks.push(cb),
      addUserUnloaded: (cb) => callbacks.push(cb),
      addAccessTokenExpired: (cb) => callbacks.push(cb),
      addSilentRenewError: (cb) => callbacks.push(cb),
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
  afterEach(() => {
    vi.useRealTimers();
  });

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
    const f = fake({ ...user, state: "/widgets" });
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

  it("lets the provider redirect see the stored user: nothing is removed before signoutRedirect", async () => {
    const f = fake(user);
    let seen: unknown;
    const manager: OidcManager = {
      ...f.manager,
      signoutRedirect: () => {
        seen = session.getUser();
        return Promise.resolve();
      },
    };
    const session = createOidcSession({ ...options, manager });
    await session.getToken();
    await session.signOut();
    expect(seen).toBeTruthy();
    expect(session.getUser()).toBeUndefined();
  });

  it("signs the user out locally when the provider cannot be asked, and reports the error", async () => {
    const f = fake(user);
    const manager: OidcManager = {
      ...f.manager,
      signoutRedirect: () => Promise.reject(new Error("no end_session_endpoint")),
    };
    const session = createOidcSession({ ...options, manager });
    await session.getToken();
    await expect(session.signOut()).rejects.toThrow(/end_session_endpoint/);
    expect(session.getUser()).toBeUndefined();
    expect(await session.getToken()).toBeUndefined();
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

  it("has not ended while the user is signed in, and has ended when the token expires and is not renewed", async () => {
    const f = fake(user);
    const session = createOidcSession({ ...options, manager: f.manager });
    await session.getToken();
    expect(session.hasEnded?.()).toBe(false);
    f.set({ ...user, expired: true });
    f.fire();
    await vi.waitFor(() => {
      expect(session.getUser()).toBeUndefined();
    });
    expect(session.hasEnded?.()).toBe(true);
  });

  it("reports a stored user that had already expired at load as an ended session", async () => {
    const session = createOidcSession({ ...options, manager: fake({ ...user, expired: true }).manager });
    await session.getToken();
    expect(session.getUser()).toBeUndefined();
    expect(session.hasEnded?.()).toBe(true);
  });

  it("does not report a session that nobody had as ended, and clears the flag by the next sign-in", async () => {
    const f = fake(null);
    const session = createOidcSession({ ...options, manager: f.manager });
    await session.getToken();
    expect(session.hasEnded?.()).toBe(false);
    f.set(user);
    await session.completeSignIn("https://app/cb?code=1");
    expect(session.hasEnded?.()).toBe(false);
    f.set({ ...user, expired: true });
    f.fire();
    await vi.waitFor(() => {
      expect(session.hasEnded?.()).toBe(true);
    });
    f.set(user);
    await session.completeSignIn("https://app/cb?code=2");
    expect(session.hasEnded?.()).toBe(false);
    expect(session.getUser()?.subject).toBe("u1");
  });

  it("is not an ended session when the person signs out", async () => {
    const f = fake(user);
    const session = createOidcSession({ ...options, manager: f.manager });
    await session.getToken();
    await session.signOut();
    expect(session.hasEnded?.()).toBe(false);
  });

  it("invalidates the session at once when the backend refuses the token: the user is gone and the session has ended", async () => {
    const f = fake(user);
    const session = createOidcSession({ ...options, manager: f.manager });
    await session.getToken();
    const listener = vi.fn();
    session.subscribe(listener);
    await session.invalidate?.();
    expect(f.manager.removeUser).toHaveBeenCalled();
    expect(session.getUser()).toBeUndefined();
    expect(session.hasEnded?.()).toBe(true);
    expect(listener).toHaveBeenCalled();
    expect(await session.getToken()).toBeUndefined();
  });

  it("serves one user object between changes, so a React subscription does not loop", async () => {
    const f = fake(user);
    const session = createOidcSession({ ...options, manager: f.manager });
    await session.getToken();
    expect(session.getUser()).toBe(session.getUser());
    const first = session.getUser();
    await session.getToken();
    expect(session.getUser()).toBe(first);
    let renders = 0;
    function Who(): React.ReactNode {
      renders += 1;
      return <p>{`user ${useAuthUser()?.name ?? "nobody"}`}</p>;
    }
    render(
      <AuthProvider session={session}>
        <Who />
      </AuthProvider>,
    );
    expect(screen.getByText("user Una")).toBeTruthy();
    expect(renders).toBeLessThan(4);
    await act(async () => {
      await session.signOut();
    });
    expect(screen.getByText("user nobody")).toBeTruthy();
    cleanup();
  });

  it("reads the stored user again for every token, so an expiry after the first read is seen", async () => {
    const f = fake(user);
    const session = createOidcSession({ ...options, manager: f.manager });
    expect(await session.getToken()).toBe("at");
    f.set({ ...user, expired: true });
    expect(await session.getToken()).toBeUndefined();
  });

  it("keeps the newest read when an older one finishes late, and survives a failed read", async () => {
    let resolveOld: (value: OidcUser | null) => void = () => undefined;
    const f = fake(null);
    let calls = 0;
    const manager: OidcManager = {
      ...f.manager,
      signinCallback: () => Promise.resolve(user),
      getUser: () => {
        calls += 1;
        return calls === 2
          ? new Promise((resolve) => {
              resolveOld = resolve;
            })
          : Promise.resolve(null);
      },
    };
    const session = createOidcSession({ ...options, manager });
    await Promise.resolve();
    const slow = session.getToken();
    await session.completeSignIn("https://app/cb?code=1");
    resolveOld(null);
    await slow;
    expect(session.getUser()?.subject).toBe("u1");
  });

  it("keeps the known user when a read after an event is rejected", async () => {
    const f = fake(user);
    let calls = 0;
    const manager: OidcManager = {
      ...f.manager,
      getUser: () => {
        calls += 1;
        return calls === 1 ? Promise.resolve(user) : Promise.reject(new Error("storage"));
      },
    };
    const session = createOidcSession({ ...options, manager });
    await vi.waitFor(() => {
      expect(session.getUser()?.subject).toBe("u1");
    });
    f.fire();
    await vi.waitFor(() => {
      expect(calls).toBeGreaterThan(1);
    });
    expect(session.getUser()?.subject).toBe("u1");
  });

  const stale: OidcUser = { ...user, expired: true, expires_in: -60, refresh_token: "rt1" };
  const fresh: OidcUser = { ...user, access_token: "at2", expires_in: 900, refresh_token: "rt2" };
  const renewable = (initial: OidcUser, signinSilent: () => Promise<OidcUser | undefined>) => {
    const f = fake(initial);
    const silent = vi.fn(signinSilent);
    let expiring: () => void = () => undefined;
    const manager: OidcManager = {
      ...f.manager,
      signinSilent: silent,
      events: {
        ...f.manager.events,
        addAccessTokenExpiring: (cb) => {
          expiring = cb;
        },
      },
    };
    return {
      ...f,
      manager,
      silent,
      expiring: () => {
        expiring();
      },
    };
  };

  it("renews a stored user that had expired at load, with one attempt for everyone who asks", async () => {
    const f = renewable(stale, () => {
      f.set(fresh);
      return Promise.resolve(fresh);
    });
    const session = createOidcSession({ ...options, manager: f.manager });
    expect(await Promise.all([session.getToken(), session.getToken()])).toEqual(["at2", "at2"]);
    expect(f.silent).toHaveBeenCalledTimes(1);
    expect(session.getUser()?.subject).toBe("u1");
    expect(session.hasEnded?.()).toBe(false);
  });

  it("renews a token that is about to expire when it is asked for, and leaves a longer one alone", async () => {
    const f = renewable({ ...user, expires_in: 31, refresh_token: "rt1" }, () => Promise.resolve(fresh));
    const session = createOidcSession({ ...options, manager: f.manager });
    expect(await session.getToken()).toBe("at");
    expect(f.silent).not.toHaveBeenCalled();
    f.set({ ...user, expires_in: 30, refresh_token: "rt1" });
    expect(await session.getToken()).toBe("at2");
  });

  it("renews when the library says that the token is about to expire", async () => {
    const f = renewable({ ...user, expires_in: 60, refresh_token: "rt1" }, () => Promise.resolve(fresh));
    createOidcSession({ ...options, manager: f.manager });
    f.expiring();
    await vi.waitFor(() => {
      expect(f.silent).toHaveBeenCalledTimes(1);
    });
  });

  it("does not send a refused refresh token again", async () => {
    const refusal = Object.assign(new Error("invalid_grant"), { name: "ErrorResponse" });
    const f = renewable(stale, () => Promise.reject(refusal));
    const session = createOidcSession({ ...options, manager: f.manager });
    expect(await session.getToken()).toBeUndefined();
    vi.useFakeTimers({ now: Date.now() + 60_000, toFake: ["Date"] });
    expect(await session.getToken()).toBeUndefined();
    f.expiring();
    await Promise.resolve();
    expect(f.silent).toHaveBeenCalledTimes(1);
    expect(session.hasEnded?.()).toBe(true);
  });

  it("tries again later after a renewal that got no answer, and keeps a token that is still valid", async () => {
    let online = false;
    const f = renewable({ ...user, expires_in: 20, refresh_token: "rt1" }, () =>
      online ? Promise.resolve(fresh) : Promise.reject(new TypeError("Failed to fetch")),
    );
    const session = createOidcSession({ ...options, manager: f.manager });
    expect(await session.getToken()).toBe("at");
    expect(await session.getToken()).toBe("at");
    expect(f.silent).toHaveBeenCalledTimes(1);
    online = true;
    vi.useFakeTimers({ now: Date.now() + 6000, toFake: ["Date"] });
    expect(await session.getToken()).toBe("at2");
  });

  it("waits for a renewal in flight before it signs out, so that the renewal does not bring the user back", async () => {
    let finish: () => void = () => undefined;
    const f = renewable(
      stale,
      () =>
        new Promise((resolve) => {
          finish = () => {
            f.set(fresh);
            resolve(fresh);
          };
        }),
    );
    const session = createOidcSession({ ...options, manager: f.manager });
    await vi.waitFor(() => {
      expect(f.silent).toHaveBeenCalled();
    });
    const out = session.signOut();
    finish();
    await out;
    expect(session.getUser()).toBeUndefined();
    expect(await session.getToken()).toBeUndefined();
  });

  it("renews without a refresh token too (a hidden frame), and does not ask again after a refusal", async () => {
    const framed: OidcUser = { ...user, expired: true, expires_in: -60 };
    const renewed = renewable(framed, () => Promise.resolve(fresh));
    expect(await createOidcSession({ ...options, manager: renewed.manager }).getToken()).toBe("at2");

    const refusal = Object.assign(new Error("login_required"), { name: "ErrorResponse" });
    const gone = renewable(framed, () => Promise.reject(refusal));
    const session = createOidcSession({ ...options, manager: gone.manager });
    expect(await session.getToken()).toBeUndefined();
    vi.useFakeTimers({ now: Date.now() + 60_000, toFake: ["Date"] });
    expect(await session.getToken()).toBeUndefined();
    expect(gone.silent).toHaveBeenCalledTimes(1);
  });

  it("does not call a session ended when the renewal of an expired token got no answer", async () => {
    let online = false;
    const f = renewable(stale, () =>
      online ? Promise.resolve(fresh) : Promise.reject(new TypeError("Failed to fetch")),
    );
    const session = createOidcSession({ ...options, manager: f.manager });
    expect(await session.getToken()).toBeUndefined();
    expect(session.hasEnded?.()).toBe(false);
    online = true;
    vi.useFakeTimers({ now: Date.now() + 6000, toFake: ["Date"] });
    expect(await session.getToken()).toBe("at2");
    expect(session.hasEnded?.()).toBe(false);
  });
});
