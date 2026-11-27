import { describe, expect, it } from "vitest";
import { shellMessages, shellMessagesCs } from "./translator.ts";

describe("the Czech texts of the shell", () => {
  it("are texts of keys that the English ones have, with the same arguments", () => {
    for (const [key, text] of Object.entries(shellMessagesCs)) {
      expect(shellMessages[key], `${key} has no English text`).toBeDefined();
      const args = (value: string): string[] => [...(value.match(/\{[a-z]+\}/g) ?? [])].sort();
      expect(args(text), `${key} has other arguments than its English text`).toEqual(
        args(shellMessages[key] ?? ""),
      );
    }
  });

  it("cover every session, user menu and validation text", () => {
    for (const key of Object.keys(shellMessages).filter((k) =>
      /^shell\.(session|user|validation)\./.test(k),
    )) {
      expect(shellMessagesCs[key], `${key} has no Czech text`).toBeDefined();
    }
  });
});
