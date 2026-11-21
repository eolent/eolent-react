import { describe, expect, it, vi } from "vitest";
import { createStaticAuthSession } from "./index.ts";

describe("static auth session", () => {
  it("serves its token and user until sign-out, and tells listeners", async () => {
    const session = createStaticAuthSession("tok", { subject: "u1", name: "Una" });
    const listener = vi.fn();
    session.subscribe(listener);
    expect(await session.getToken()).toBe("tok");
    expect(session.getUser()?.name).toBe("Una");
    await session.signOut();
    expect(await session.getToken()).toBeUndefined();
    expect(session.getUser()).toBeUndefined();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("has no user without a token and cannot start a sign-in", async () => {
    const session = createStaticAuthSession(undefined, { subject: "u1" });
    expect(session.getUser()).toBeUndefined();
    await expect(session.signIn()).rejects.toThrow(/static session/);
    expect(await session.completeSignIn("https://app/cb")).toBeUndefined();
  });
});
