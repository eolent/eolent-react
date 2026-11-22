import { describe, expect, it } from "vitest";
import { mayReadTokens, parseTokens } from "./dev-tokens.ts";

describe("development tokens", () => {
  it("serves loopback peers only, and not what a proxy or tunnel forwarded", () => {
    expect(mayReadTokens("127.0.0.1", {})).toBe(true);
    expect(mayReadTokens("::1", {})).toBe(true);
    expect(mayReadTokens("::ffff:127.0.0.1", {})).toBe(true);
    expect(mayReadTokens("192.168.1.20", {})).toBe(false);
    expect(mayReadTokens(undefined, {})).toBe(false);
    for (const header of ["x-forwarded-for", "x-forwarded-host", "forwarded", "x-real-ip"]) {
      expect(mayReadTokens("127.0.0.1", { [header]: "203.0.113.9" })).toBe(false);
    }
  });

  it("reads the token lines and ignores everything else", () => {
    expect(
      parseTokens("EOLENT_TOKEN_TENANT_A=abc.def\nOTHER=x\n  EOLENT_TOKEN_HOST=h.i  \nEOLENT_TOKEN_EMPTY=\n"),
    ).toEqual({
      TENANT_A: "abc.def",
      HOST: "h.i",
    });
    expect(parseTokens("")).toEqual({});
  });
});
