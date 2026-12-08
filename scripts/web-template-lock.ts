// Writes packages/web/template/package-lock.json, the lock file every web project starts with.
// Without it the first `npm install` resolves the whole tree itself, which npm 10.9.3 (the npm of Node.js 22.18) cannot do for this tree
// (`Cannot read properties of null (reading 'edgesOut')`), and the third-party packages are not pinned by hash.
// Usage: node scripts/web-template-lock.ts [folder of the packed tarballs, default artifacts]   (run `pnpm check:packages` first)
// Run it when a package's dependencies or the template's package.json change, and before each release (docs/releasing.md); the test
// packages/web/src/template-lock.test.ts fails while the lock file does not match them.
// The @eolent packages are resolved from the tarballs of this workspace, so the lock file can be written before they are published. Their
// entries keep only the version (the template's EOLENT_VERSION), no `resolved` and no `integrity`: npm fetches them from the registry by version.
// Every other package keeps the registry address and hash npm wrote. The lines of @eolent/identity and oidc-client-ts in the root entry are
// left out for a web project with its own sign-in (`--auth own`), like in the template's package.json.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const artifacts = resolve(process.argv[2] ?? "artifacts");
const template = join(root, "packages/web/template");
const version = (
  JSON.parse(readFileSync(join(root, "packages/core/package.json"), "utf8")) as { version: string }
).version;

const tarballs = new Map<string, string>();
for (const name of readdirSync(artifacts).filter((file) => file.endsWith(".tgz"))) {
  const match = /^eolent-(.+)-\d+\.\d+\.\d+.*\.tgz$/.exec(name);
  if (match?.[1] !== undefined) tarballs.set(`@eolent/${match[1]}`, `file:${join(artifacts, name)}`);
}
if (tarballs.size === 0)
  throw new Error(`no @eolent tarballs in ${artifacts}; run pnpm check:packages first`);

// The template's package.json with every conditional line kept (the default sign-in has the most dependencies).
const templateText = readFileSync(join(template, "package.json"), "utf8")
  .split("\n")
  .filter((line) => !line.trimStart().startsWith("//#"))
  .join("\n")
  .replaceAll("EOLENT_VERSION", version);
interface Manifest {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
  overrides?: Record<string, string>;
}
const manifest = JSON.parse(templateText) as Manifest;
const local = (dependencies: Record<string, string>) =>
  Object.fromEntries(Object.entries(dependencies).map(([name, spec]) => [name, tarballs.get(name) ?? spec]));
manifest.dependencies = local(manifest.dependencies);
manifest.overrides = Object.fromEntries(tarballs);

const work = mkdtempSync(join(tmpdir(), "eolent-web-lock-"));
try {
  writeFileSync(join(work, "package.json"), JSON.stringify(manifest, null, 2));
  execFileSync(
    "npx",
    ["-y", "npm@11", "install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"],
    { cwd: work, stdio: "inherit" },
  );
  interface Entry {
    version?: string;
    resolved?: string;
    integrity?: string;
    inBundle?: boolean;
    dependencies?: Record<string, string>;
    [key: string]: unknown;
  }
  const lock = JSON.parse(readFileSync(join(work, "package-lock.json"), "utf8")) as {
    name: string;
    packages: Record<string, Entry>;
  };
  const templateManifest = JSON.parse(templateText.replaceAll(version, "EOLENT_VERSION")) as Manifest & {
    name: string;
  };
  lock.name = templateManifest.name;
  const rootEntry = lock.packages[""];
  if (rootEntry === undefined) throw new Error("the lock file has no root entry");
  rootEntry.name = templateManifest.name;
  rootEntry.dependencies = templateManifest.dependencies;
  delete rootEntry.overrides;
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (path === "") continue;
    if (path.startsWith("node_modules/@eolent/")) {
      entry.version = "EOLENT_VERSION";
      delete entry.resolved;
      delete entry.integrity;
    } else if (
      entry.inBundle !== true &&
      (!entry.resolved?.startsWith("https://registry.npmjs.org/") || !entry.integrity?.startsWith("sha512-"))
    ) {
      // A package bundled inside another one (inBundle) comes with it and is checked by the hash of the package that bundles it.
      throw new Error(`${path} has no registry address or sha512 hash in the lock file`);
    }
    for (const name of Object.keys(entry.dependencies ?? {})) {
      if (name.startsWith("@eolent/") && entry.dependencies !== undefined)
        entry.dependencies[name] = "EOLENT_VERSION";
    }
  }
  const text = JSON.stringify(lock, null, 2) + "\n";
  if (text.includes("file:")) throw new Error("a local tarball address was left in the lock file");
  // What a web project with its own sign-in does not have: the root's @eolent/identity and oidc-client-ts, and every package entry that
  // only they reach. Those lines and entries are wrapped in the template's `//#if (!AuthOwn)`, as in its package.json.
  const ownOnly = new Set(["@eolent/identity", "oidc-client-ts"]);
  const rootNames = (skip: Set<string>) =>
    Object.keys({
      ...rootEntry.dependencies,
      ...(rootEntry.devDependencies as Record<string, string> | undefined),
    }).filter((name) => !skip.has(name));
  const all = reachable(lock.packages, rootNames(new Set()));
  const own = reachable(lock.packages, rootNames(ownOnly));
  const withoutOwn = new Set([...all].filter((path) => !own.has(path)));
  const unreached = Object.keys(lock.packages).filter(
    (path) => path !== "" && !all.has(path) && lock.packages[path]?.inBundle !== true,
  );
  if (unreached.length > 0) throw new Error(`entries no dependency reaches: ${unreached.join(", ")}`);
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line === '    "": {');
  const end = lines.findIndex((line, index) => index > start && line === "    },");
  const out: string[] = [];
  let open = false;
  lines.forEach((line, index) => {
    const rootLine = index > start && index < end && /^ {8}"(@eolent\/identity|oidc-client-ts)": /.test(line);
    const entry = /^ {4}"(node_modules\/[^"]+)": \{$/.exec(line)?.[1];
    if (rootLine) out.push("        //#if (!AuthOwn)");
    if (entry !== undefined && withoutOwn.has(entry)) {
      out.push("    //#if (!AuthOwn)");
      open = true;
    }
    out.push(line);
    if (rootLine) out.push("        //#endif");
    if (open && (line === "    }," || line === "    }")) {
      if (line === "    }")
        throw new Error(
          "the last entry of the lock file is one a web project with its own sign-in leaves out",
        );
      out.push("    //#endif");
      open = false;
    }
  });
  writeFileSync(join(template, "package-lock.json"), out.join("\n"));
  console.log(
    `wrote packages/web/template/package-lock.json (${String(Object.keys(lock.packages).length - 1)} packages, @eolent ${version} from ${artifacts})`,
  );
} finally {
  rmSync(work, { recursive: true, force: true });
}

/** The entries (`node_modules/...` paths) that the named root dependencies reach, through dependencies, optional dependencies and the peers that are not optional, resolved as npm does: the nearest `node_modules` up the path. */
function reachable(
  packages: Record<
    string,
    {
      dependencies?: Record<string, string>;
      optionalDependencies?: Record<string, string>;
      peerDependencies?: Record<string, string>;
      peerDependenciesMeta?: Record<string, { optional?: boolean }>;
    }
  >,
  roots: readonly string[],
): Set<string> {
  const seen = new Set<string>();
  const resolve = (from: string, name: string): string | undefined => {
    for (let base = from; ; base = base.slice(0, Math.max(0, base.lastIndexOf("/node_modules/")))) {
      const path = base === "" ? `node_modules/${name}` : `${base}/node_modules/${name}`;
      if (path in packages) return path;
      if (base === "") return undefined;
    }
  };
  const visit = (path: string | undefined) => {
    if (path === undefined || seen.has(path)) return;
    seen.add(path);
    const entry = packages[path] ?? {};
    const peers = Object.keys(entry.peerDependencies ?? {}).filter(
      (name) => entry.peerDependenciesMeta?.[name]?.optional !== true,
    );
    for (const name of [
      ...Object.keys(entry.dependencies ?? {}),
      ...Object.keys(entry.optionalDependencies ?? {}),
      ...peers,
    ]) {
      visit(resolve(path, name));
    }
  };
  for (const name of roots) visit(resolve("", name));
  return seen;
}
