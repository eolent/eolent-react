import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPasswordSession, jwtExpiry } from "./index.ts";
import type { PasswordLogin } from "./index.ts";

interface Credentials {
  readonly email: string;
  readonly password: string;
}

function memoryStorage(
  initial: Record<string, string> = {},
): Storage & { readonly data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get length() {
      return data.size;
    },
    clear: () => {
      data.clear();
    },
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

const base64Url = (value: unknown): string =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const jwt = (claims: Record<string, unknown>): string =>
  `${base64Url({ alg: "HS256", typ: "JWT" })}.${base64Url(claims)}.signature`;

const una = { subject: "u1", name: "Una" };
const credentials: Credentials = { email: "una@example.org", password: "pw" };
const key = "eolent.password-session";

function session(
  options: {
    login?: (c: Credentials) => Promise<PasswordLogin>;
    storage?: Storage;
    now?: () => number;
    storageKey?: string;
  } = {},
) {
  return createPasswordSession<Credentials>({
    login: options.login ?? (() => Promise.resolve({ token: "opaque", user: una })),
    ...options,
  });
}

describe("jwtExpiry", () => {
  it("reads exp in milliseconds, and says nothing for a token it cannot read", () => {
    expect(jwtExpiry(jwt({ exp: 2000 }))).toBe(2_000_000);
    expect(jwtExpiry(jwt({ sub: "x" }))).toBeUndefined();
    expect(jwtExpiry(jwt({ exp: "soon" }))).toBeUndefined();
    expect(jwtExpiry("opaque-token")).toBeUndefined();
    expect(jwtExpiry("a.%%%.c")).toBeUndefined();
  });
});

describe("password session", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("signs in through the application's login call, keeps the result and tells listeners", async () => {
    const login = vi.fn(() => Promise.resolve({ token: "tok", user: una }));
    const storage = memoryStorage();
    const s = session({ login, storage });
    const listener = vi.fn();
    s.subscribe(listener);
    expect(s.getUser()).toBeUndefined();
    expect(await s.getToken()).toBeUndefined();
    await s.logIn(credentials);
    expect(login).toHaveBeenCalledWith(credentials);
    expect(await s.getToken()).toBe("tok");
    expect(s.getUser()).toEqual(una);
    expect(s.hasEnded?.()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.data.has(key)).toBe(true);
  });

  it("has no redirect: signIn and completeSignIn do nothing", async () => {
    const s = session();
    await expect(s.signIn("/back")).resolves.toBeUndefined();
    await expect(s.completeSignIn("https://app/cb?code=1")).resolves.toBeUndefined();
    expect(s.getUser()).toBeUndefined();
  });

  it("restores the session after a reload", async () => {
    const storage = memoryStorage();
    await session({ storage }).logIn(credentials);
    const reloaded = session({ storage });
    expect(await reloaded.getToken()).toBe("opaque");
    expect(reloaded.getUser()).toEqual(una);
    expect(reloaded.hasEnded?.()).toBe(false);
  });

  it("uses the storage key it is given", async () => {
    const storage = memoryStorage();
    await session({ storage, storageKey: "shop.session" }).logIn(credentials);
    expect([...storage.data.keys()]).toEqual(["shop.session"]);
  });

  it("signs out: the token and the user are gone, and that is not an ended session", async () => {
    const storage = memoryStorage();
    const s = session({ storage });
    await s.logIn(credentials);
    await s.signOut();
    expect(await s.getToken()).toBeUndefined();
    expect(s.getUser()).toBeUndefined();
    expect(s.hasEnded?.()).toBe(false);
    expect(storage.data.size).toBe(0);
  });

  it("invalidates: the host refused the token, so the session has ended until the next sign-in", async () => {
    const s = session();
    await s.logIn(credentials);
    await s.invalidate?.();
    expect(s.getUser()).toBeUndefined();
    expect(s.hasEnded?.()).toBe(true);
    await s.logIn(credentials);
    expect(s.hasEnded?.()).toBe(false);
  });

  describe("expiry", () => {
    it("takes the expiry from the exp claim and drops the token when it passes", async () => {
      let clock = 1_000_000;
      const storage = memoryStorage();
      const s = session({
        login: () => Promise.resolve({ token: jwt({ exp: 2000 }), user: una }),
        storage,
        now: () => clock,
      });
      const listener = vi.fn();
      await s.logIn(credentials);
      s.subscribe(listener);
      expect(await s.getToken()).toBeDefined();
      clock = 2_000_000;
      expect(s.getUser()).toBeUndefined();
      expect(s.hasEnded?.()).toBe(true);
      expect(await s.getToken()).toBeUndefined();
      expect(listener).toHaveBeenCalledTimes(1);
      expect(storage.data.size).toBe(0);
    });

    it("tells the listeners when the token expires, without anything reading the session", async () => {
      const s = session({
        login: () => Promise.resolve({ token: "opaque", user: una, expiresAt: Date.now() + 5000 }),
        now: () => Date.now(),
      });
      await s.logIn(credentials);
      const listener = vi.fn();
      s.subscribe(listener);
      vi.advanceTimersByTime(4999);
      expect(listener).not.toHaveBeenCalled();
      expect(s.getUser()).toEqual(una);
      vi.advanceTimersByTime(1);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(s.getUser()).toBeUndefined();
      expect(s.hasEnded?.()).toBe(true);
    });

    it("stops the timer when the person signs out, and waits out an expiry longer than a timer can", async () => {
      const s = session({
        login: () =>
          Promise.resolve({ token: "opaque", user: una, expiresAt: Date.now() + 40 * 24 * 3600 * 1000 }),
        now: () => Date.now(),
      });
      await s.logIn(credentials);
      const listener = vi.fn();
      s.subscribe(listener);
      vi.advanceTimersByTime(39 * 24 * 3600 * 1000);
      expect(listener).not.toHaveBeenCalled();
      vi.advanceTimersByTime(2 * 24 * 3600 * 1000);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(s.hasEnded?.()).toBe(true);
      await s.logIn(credentials);
      listener.mockClear();
      await s.signOut();
      expect(listener).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60 * 24 * 3600 * 1000);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(s.hasEnded?.()).toBe(false);
    });

    it("drops a restored token at its expiry too", () => {
      const storage = memoryStorage({
        [key]: JSON.stringify({ token: "t", user: una, expires: Date.now() + 3000 }),
      });
      const s = session({ storage, now: () => Date.now() });
      const listener = vi.fn();
      s.subscribe(listener);
      expect(s.getUser()).toEqual(una);
      vi.advanceTimersByTime(3000);
      expect(listener).toHaveBeenCalledTimes(1);
      expect(s.hasEnded?.()).toBe(true);
      expect(storage.data.size).toBe(0);
    });

    it("prefers the expiresAt that login returns to the exp claim", async () => {
      let clock = 1_000_000;
      const s = session({
        login: () => Promise.resolve({ token: jwt({ exp: 9999 }), user: una, expiresAt: 1_500_000 }),
        now: () => clock,
      });
      await s.logIn(credentials);
      clock = 1_500_000;
      expect(await s.getToken()).toBeUndefined();
      expect(s.hasEnded?.()).toBe(true);
    });

    it("keeps a token that has no known expiry until sign-out or invalidate", async () => {
      let clock = 0;
      const s = session({
        login: () => Promise.resolve({ token: jwt({ sub: "x" }), user: una }),
        now: () => clock,
      });
      await s.logIn(credentials);
      clock = Number.MAX_SAFE_INTEGER;
      expect(await s.getToken()).toBeDefined();
      expect(s.hasEnded?.()).toBe(false);
    });

    it("drops a restored token that is past its expiry at once, and counts that as an ended session", () => {
      const stored = JSON.stringify({ token: "t", user: una, expires: 1000 });
      const storage = memoryStorage({ [key]: stored });
      const s = session({ storage, now: () => 5000 });
      expect(s.getUser()).toBeUndefined();
      expect(s.hasEnded?.()).toBe(true);
      expect(storage.data.size).toBe(0);
    });

    it("keeps a restored token that is still valid", async () => {
      const storage = memoryStorage({ [key]: JSON.stringify({ token: "t", user: una, expires: 9000 }) });
      const s = session({ storage, now: () => 5000 });
      expect(await s.getToken()).toBe("t");
    });
  });

  describe("failures", () => {
    it("rejects with the error of a failing login and leaves the current session as it was", async () => {
      let fail = false;
      const s = session({
        login: () =>
          fail
            ? Promise.reject(new Error("credentials invalid"))
            : Promise.resolve({ token: "tok", user: una }),
      });
      await s.logIn(credentials);
      fail = true;
      await expect(s.logIn(credentials)).rejects.toThrow("credentials invalid");
      expect(await s.getToken()).toBe("tok");
      expect(s.getUser()).toEqual(una);
    });

    it("works in memory when the storage throws", async () => {
      const inner = memoryStorage();
      const broken: Storage = {
        length: 0,
        clear: () => {
          inner.clear();
        },
        key: () => null,
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("full");
        },
        removeItem: () => {
          throw new Error("blocked");
        },
      };
      const s = session({ storage: broken });
      await s.logIn(credentials);
      expect(await s.getToken()).toBe("opaque");
      await s.signOut();
      expect(s.getUser()).toBeUndefined();
    });

    it("ignores a stored value that is not a session", () => {
      for (const text of [
        "not json",
        "null",
        "[]",
        JSON.stringify({ token: "", user: una }),
        JSON.stringify({ token: "t" }),
        JSON.stringify({ token: "t", user: {} }),
        JSON.stringify({ token: "t", user: una, expires: "soon" }),
      ]) {
        const s = session({ storage: memoryStorage({ [key]: text }) });
        expect(s.getUser(), text).toBeUndefined();
        expect(s.hasEnded?.(), text).toBe(false);
      }
    });

    it("ignores the answer of a login that was still waiting when the person signed out or another login began", async () => {
      const waiting: ((login: PasswordLogin) => void)[] = [];
      const s = session({ login: () => new Promise<PasswordLogin>((resolve) => waiting.push(resolve)) });
      const first = s.logIn(credentials);
      await s.signOut();
      waiting[0]?.({ token: "late", user: una });
      await first;
      expect(s.getUser()).toBeUndefined();
      expect(await s.getToken()).toBeUndefined();
      const older = s.logIn(credentials);
      const newer = s.logIn(credentials);
      waiting[2]?.({ token: "newer", user: una });
      await newer;
      waiting[1]?.({ token: "older", user: { subject: "u2" } });
      await older;
      expect(await s.getToken()).toBe("newer");
      const refused = s.logIn(credentials);
      await s.invalidate?.();
      waiting[3]?.({ token: "after", user: una });
      await refused;
      expect(s.getUser()).toBeUndefined();
      expect(s.hasEnded?.()).toBe(true);
    });

    it("keeps the session in memory when storage is given as undefined on purpose, and uses sessionStorage when the option is left out", async () => {
      const fake = memoryStorage();
      vi.stubGlobal("sessionStorage", fake);
      try {
        const memoryOnly = createPasswordSession<Credentials>({
          login: () => Promise.resolve({ token: "tok", user: una }),
          storage: undefined,
        });
        await memoryOnly.logIn(credentials);
        expect(fake.data.size).toBe(0);
        const standard = createPasswordSession<Credentials>({
          login: () => Promise.resolve({ token: "tok", user: una }),
        });
        await standard.logIn(credentials);
        expect(fake.data.size).toBe(1);
      } finally {
        vi.unstubAllGlobals();
      }
    });

    it("works in memory when the environment has no sessionStorage", async () => {
      const s = createPasswordSession<Credentials>({
        login: () => Promise.resolve({ token: "tok", user: una }),
        storage: undefined,
      });
      await s.logIn(credentials);
      expect(await s.getToken()).toBe("tok");
    });
  });
});
