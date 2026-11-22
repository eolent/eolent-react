import { describe, expect, it } from "vitest";
import { mayReadTokens, parseTokens } from "./dev-tokens.ts";

const local = { host: "localhost:5173" };

describe("development tokens", () => {
  it("serves loopback peers only, and not what a proxy or tunnel forwarded", () => {
    expect(mayReadTokens("127.0.0.1", local)).toBe(true);
    expect(mayReadTokens("::1", local)).toBe(true);
    expect(mayReadTokens("::ffff:127.0.0.1", local)).toBe(true);
    expect(mayReadTokens("192.168.1.20", local)).toBe(false);
    expect(mayReadTokens(undefined, local)).toBe(false);
    for (const header of ["x-forwarded-for", "x-forwarded-host", "forwarded", "x-real-ip"]) {
      expect(mayReadTokens("127.0.0.1", { ...local, [header]: "203.0.113.9" })).toBe(false);
    }
  });

  it("accepts only local host names, so a rebinding page is refused", () => {
    for (const host of ["localhost", "localhost:5173", "LOCALHOST:5173", "127.0.0.1:5173", "[::1]:5173"]) {
      expect(mayReadTokens("127.0.0.1", { host })).toBe(true);
    }
    for (const host of ["evil.example.com", "evil.example.com:5173", "127.0.0.1.evil.example.com", ""]) {
      expect(mayReadTokens("127.0.0.1", { host })).toBe(false);
    }
    expect(mayReadTokens("127.0.0.1", {})).toBe(false);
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
