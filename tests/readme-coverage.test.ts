import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The kit's documentation for an agent is each package's README: the command line indexes `web/node_modules/@eolent/*/README.md` of an application, so `search_docs` answers for the kit
// (docs/plans/agent-web-gaps.md). This test keeps it complete: every name that an entry point of a package exports has its own entry (a bullet like - `Name` (kind): ...) under the heading of that entry point (### `@eolent/<package>/<entry>`) in that package's README.
// A name that is deliberately left out is listed in `notDocumented` with the reason.
const packagesDir = join(import.meta.dirname, "..", "packages");

/** `package/entry` -> names left out of the README, each with its reason. */
const notDocumented: Readonly<Record<string, Readonly<Record<string, string>>>> = {};

const options: ts.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  allowImportingTsExtensions: true,
  noEmit: true,
  skipLibCheck: true,
  strict: true,
  types: [],
};

function exportsOf(entry: string): readonly string[] {
  const program = ts.createProgram([entry], options);
  const checker = program.getTypeChecker();
  const source = program.getSourceFile(entry);
  const symbol = source === undefined ? undefined : checker.getSymbolAtLocation(source);
  return symbol === undefined ? [] : checker.getExportsOfModule(symbol).map((exported) => exported.getName());
}

/** The exports a README lists under the heading of an entry point: the bullets "- `Name` (kind): ..." between that heading and the next one. Undefined when there is no such heading. */
function listedUnder(readme: string, heading: string): ReadonlySet<string> | undefined {
  const lines = readme.split("\n");
  const start = lines.findIndex((line) => line.trim() === `### \`${heading}\``);
  if (start < 0) {
    return undefined;
  }

  const names = new Set<string>();
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("#")) {
      break;
    }

    const match = /^- `([^`]+)` \(/.exec(line);
    if (match?.[1] !== undefined) {
      names.add(match[1]);
    }
  }

  return names;
}

const cases = readdirSync(packagesDir, { withFileTypes: true })
  .filter((folder) => folder.isDirectory())
  .flatMap((folder) => {
    const manifest = JSON.parse(readFileSync(join(packagesDir, folder.name, "package.json"), "utf8")) as {
      exports?: Record<string, string>;
    };
    return Object.entries(manifest.exports ?? {})
      .filter(([, target]) => /\.tsx?$/.test(target))
      .map(([subpath, target]) => ({
        folder: folder.name,
        subpath,
        entry: join(packagesDir, folder.name, target),
      }));
  });

describe("the README of each package", () => {
  it("exists and has a section for the package's API", () => {
    expect(cases.length).toBeGreaterThan(0);
    for (const folder of new Set(cases.map((c) => c.folder))) {
      const text = readFileSync(join(packagesDir, folder, "README.md"), "utf8");
      expect(text, `${folder}/README.md`).toMatch(/^## API/m);
    }
  });

  it.each(cases)("names every export of $folder $subpath", ({ folder, subpath, entry }) => {
    const readme = readFileSync(join(packagesDir, folder, "README.md"), "utf8");
    const left = notDocumented[`${folder}${subpath === "." ? "" : subpath.slice(1)}`] ?? {};
    const heading = `@eolent/${folder}${subpath === "." ? "" : subpath.slice(1)}`;
    const listed = listedUnder(readme, heading);
    expect(
      listed,
      `${folder}/README.md has no heading "### \`${heading}\`" for this entry point`,
    ).toBeDefined();
    const exported = exportsOf(entry);
    const missing = exported.filter((name) => !(name in left) && listed?.has(name) !== true);
    expect(
      missing,
      `${folder}/README.md does not list these exports under "### \`${heading}\`" as "- \`Name\` (kind): ..."`,
    ).toEqual([]);
    const stale = [...(listed ?? [])].filter((name) => !exported.includes(name));
    expect(
      stale,
      `${folder}/README.md lists these under "### \`${heading}\`" but the entry point does not export them`,
    ).toEqual([]);
    const staleLeft = Object.keys(left).filter((name) => !exported.includes(name));
    expect(staleLeft, `notDocumented of ${heading} names things the entry point does not export`).toEqual([]);
  });
});
