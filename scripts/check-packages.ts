// Packs every package of packages/* into a folder and checks the tarballs before they are published (plan item P0):
// the metadata npm shows, the files that must and must not be inside, and the shape of the entry points (publint, and are-the-types-wrong for ESM-only packages).
// Usage: node scripts/check-packages.ts [folder] [expected-version]
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const folder = process.argv[2] ?? "artifacts";
const expectedVersion = process.argv[3];
const root = fileURLToPath(new URL("..", import.meta.url));
const problems: string[] = [];

rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });
// A private package is not published from here: @eolent/parties and @eolent/invoicing are add-on modules that move to repositories of their own (hub ADR 0013),
// and their next versions are published from there, so this repository packs and checks only the packages it publishes.
const packageFolders = readdirSync(join(root, "packages"), { withFileTypes: true }).filter(
  (entry) =>
    entry.isDirectory() &&
    (
      JSON.parse(readFileSync(join(root, "packages", entry.name, "package.json"), "utf8")) as {
        private?: boolean;
      }
    ).private !== true,
);
for (const entry of packageFolders) {
  execFileSync("pnpm", ["pack", "--pack-destination", join(process.cwd(), folder)], {
    cwd: join(root, "packages", entry.name),
    stdio: "inherit",
  });
}

const tarballs = readdirSync(folder)
  .filter((name) => name.endsWith(".tgz"))
  .sort();
if (tarballs.length !== packageFolders.length) {
  problems.push(`${String(packageFolders.length)} packages but ${String(tarballs.length)} tarballs`);
}

for (const tarball of tarballs) {
  const path = join(folder, tarball);
  const files = execFileSync("tar", ["-tzf", path], { encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((file) => file.replace(/^package\//, ""));
  const manifest = JSON.parse(
    execFileSync("tar", ["-xzOf", path, "package/package.json"], { encoding: "utf8" }),
  ) as Record<string, unknown> & {
    name?: string;
    version?: string;
    license?: string;
    private?: boolean;
    repository?: { url?: string };
    main?: string;
    types?: string;
  };
  const name = manifest.name ?? tarball;
  const need = (ok: boolean, message: string) => {
    if (!ok) {
      problems.push(`${name}: ${message}`);
    }
  };
  need(name.startsWith("@eolent/"), "the name is not in the @eolent scope");
  need(manifest.private !== true, "the package is private");
  need(manifest.license === "Apache-2.0", "the licence is not Apache-2.0");
  need(Boolean(manifest.repository?.url), "no repository url");
  need(
    expectedVersion === undefined || manifest.version === expectedVersion,
    `the version ${manifest.version ?? "(none)"} is not ${expectedVersion ?? ""}`,
  );
  need(
    files.includes("README.md") && files.includes("LICENSE"),
    "README.md or LICENSE is missing from the tarball",
  );
  need(
    files.some((file) => file.startsWith("dist/") && file.endsWith(".js")) &&
      files.some((file) => file.endsWith(".d.ts")),
    "no compiled JavaScript or declarations in dist",
  );
  need(!files.some((file) => file.startsWith("src/")), "the sources are in the tarball");
  // The web project template of @eolent/web carries the tests of the project it writes; they are files, not this package's tests.
  need(
    !files.some((file) => /\.test\.tsx?$/.test(file) && !file.startsWith("template/")),
    "test files are in the tarball",
  );
  need(
    (manifest.main ?? "").startsWith("./dist/") && (manifest.types ?? "").startsWith("./dist/"),
    "main and types do not point into dist (publishConfig was not applied)",
  );

  for (const [tool, args] of [
    ["publint", [path]],
    // A stylesheet entry point (theme.css, styles.css) has no JavaScript or types to resolve: leave it out of the types check.
    [
      "attw",
      [
        path,
        "--profile",
        "esm-only",
        ...(name === "@eolent/ui" ? ["--exclude-entrypoints", "./theme.css", "./styles.css"] : []),
      ],
    ],
  ] as const) {
    try {
      execFileSync(join(root, "node_modules", ".bin", tool), args, { stdio: "pipe", encoding: "utf8" });
    } catch (error) {
      const { stdout = "", stderr = "" } = error as { stdout?: string; stderr?: string };
      const output = stdout + stderr;
      problems.push(`${name}: ${tool} found problems:\n${output.trim()}`);
    }
  }
}

const real = problems.filter(Boolean);
for (const problem of real) {
  console.error(problem);
}
console.log(`${String(tarballs.length)} packages checked, ${String(real.length)} problems`);
process.exit(real.length === 0 ? 0 : 1);
