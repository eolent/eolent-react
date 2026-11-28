import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// The kit's documentation for an agent is each package's README: the command line indexes `web/node_modules/@eolent/*/README.md` of an application, so `search_docs` answers for the kit
// (docs/plans/agent-web-gaps.md). This test keeps it complete: every name that an entry point of a package exports is named in that package's README, in a code span or a heading.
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

/** The identifiers a README names: those in inline code spans and in headings, outside fenced examples (an import in an example does not document anything). */
function namedIn(readme: string): ReadonlySet<string> {
  const prose = readme.replace(/^```[\s\S]*?^```/gm, "");
  const places = [...prose.matchAll(/`([^`]+)`/g)]
    .map((m) => m[1] ?? "")
    .concat(prose.split("\n").filter((line) => line.startsWith("#")));
  return new Set(places.flatMap((place) => place.match(/[A-Za-z_$][\w$]*/g) ?? []));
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
    const named = namedIn(readme);
    const missing = exportsOf(entry).filter((name) => !(name in left) && !named.has(name));
    expect(
      missing,
      `${folder}/README.md does not name these exports of ${folder}${subpath === "." ? "" : subpath.slice(1)}`,
    ).toEqual([]);
  });
});
