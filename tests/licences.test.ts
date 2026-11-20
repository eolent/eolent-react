import { describe, expect, it } from "vitest";
import { mergeLicences, outsideAllowed, parsePnpmLicences } from "../scripts/licences.ts";

const allowed = new Set(["MIT", "Apache-2.0"]);

describe("licence scan helpers", () => {
  it("flags a runtime dependency whose licence is not allowed", () => {
    const found = outsideAllowed(
      { MIT: [{ name: "a", versions: ["1.0.0"] }], WTFPL: [{ name: "left-pad", versions: ["1.3.0"] }] },
      allowed,
    );
    expect(found).toEqual(["left-pad@1.3.0 (WTFPL)"]);
  });

  it("accepts only allowed licences", () => {
    expect(outsideAllowed({ "Apache-2.0": [{ name: "b", versions: ["2.0.0"] }] }, allowed)).toEqual([]);
  });

  it("treats the pnpm 'no packages' sentence as an empty result", () => {
    expect(parsePnpmLicences("No licenses in packages found\n")).toEqual({});
  });

  it("fails on output that is not the expected JSON, so the scan never fails open", () => {
    expect(() => parsePnpmLicences("Update available! pnpm 11\n{}")).toThrow();
    expect(() => parsePnpmLicences("[]")).toThrow();
  });

  it("merges the results of several packages by licence", () => {
    const merged = { MIT: [{ name: "a", versions: ["1"] }] };
    mergeLicences(merged, { MIT: [{ name: "b", versions: ["2"] }], ISC: [{ name: "c", versions: ["3"] }] });
    expect(Object.keys(merged).sort()).toEqual(["ISC", "MIT"]);
    expect(merged.MIT).toHaveLength(2);
  });
});
