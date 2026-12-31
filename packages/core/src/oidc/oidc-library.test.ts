// @vitest-environment jsdom
// The session over the library's own `UserManager`, with only the provider's answers stubbed: the mapping of the user, the renewal and the event wiring.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createOidcSession } from "./index.ts";

const authority = "https://idp.example.test";
const options = {
  authority,
  clientId: "app",
  redirectUri: "https://app.example.test/cb",
  scope: "openid offline_access",
};

function store(secondsLeft: number): void {
  const now = Math.floor(Date.now() / 1000);
  window.sessionStorage.setItem(
    `oidc.user:${authority}:app`,
    JSON.stringify({
      access_token: "at1",
      refresh_token: "rt1",
      token_type: "Bearer",
      scope: options.scope,
      profile: { sub: "u1", iss: authority, aud: "app", iat: now, exp: now + secondsLeft },
      expires_at: now + secondsLeft,
    }),
  );
}

/** Answers discovery and the token endpoint; returns the bodies of the token requests. */
function provider(status: number, answer: object): string[] {
  const requests: string[] = [];
  vi.stubGlobal("fetch", (url: URL | string, init?: { body?: URLSearchParams }) => {
    const discovery = String(url).endsWith("/.well-known/openid-configuration");
    if (!discovery) {
      requests.push(String(init?.body));
    }
    return Promise.resolve(
      new Response(
        JSON.stringify(discovery ? { issuer: authority, token_endpoint: `${authority}/token` } : answer),
        {
          status: discovery ? 200 : status,
          headers: { "Content-Type": "application/json" },
        },
      ),
    );
  });
  return requests;
}

const renewed = { access_token: "at2", refresh_token: "rt2", token_type: "Bearer", expires_in: 900 };

describe("OIDC session over oidc-client-ts", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
  });

  it("renews an expired stored user with its refresh token", async () => {
    store(-60);
    const requests = provider(200, renewed);
    const session = createOidcSession(options);
    expect(await session.getToken()).toBe("at2");
    expect(requests).toHaveLength(1);
    expect(requests[0]).toContain("grant_type=refresh_token");
    expect(requests[0]).toContain("refresh_token=rt1");
  });

  it("does not send a refresh token again that the provider refused (the library's ErrorResponse)", async () => {
    store(-60);
    const requests = provider(400, { error: "invalid_grant" });
    const session = createOidcSession(options);
    expect(await session.getToken()).toBeUndefined();
    vi.useFakeTimers({ now: Date.now() + 60_000, toFake: ["Date"] });
    expect(await session.getToken()).toBeUndefined();
    expect(requests).toHaveLength(1);
  });

  it("renews on the library's expiring event, with no token asked for", async () => {
    store(61);
    const requests = provider(200, renewed);
    createOidcSession(options);
    await vi.waitFor(
      () => {
        expect(requests).toHaveLength(1);
      },
      { timeout: 4000 },
    );
  });
});
