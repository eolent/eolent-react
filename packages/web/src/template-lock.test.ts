// The lock file of the web project template (package-lock.json) against what it must pin: the template's own dependencies, and for each
// @eolent package the dependencies it declares in this workspace. Without the lock file the first `npm install` of a web project resolves
// the tree itself, which npm 10.9.3 (the npm of Node.js 22.18) cannot do for this tree. When this test fails, write the lock file again:
// `pnpm check:packages && node scripts/web-template-lock.ts`.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { webFiles } from "./template.ts";

interface Entry {
  version?: string;
  resolved?: string;
  integrity?: string;
  inBundle?: boolean;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}
interface Lock {
  name: string;
  lockfileVersion: number;
  packages: Record<string, Entry>;
}
interface Manifest {
  name: string;
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
}

const version = "9.8.7-test.1";
const project = (auth: "oidc" | "own") =>
  webFiles({ name: "Tickets", eolentVersion: version, apiUrl: "http://localhost:8081", auth });
const text = (files: Map<string, string>, path: string): string => files.get(path) ?? "";
const workspace = (name: string): { dependencies?: Record<string, string> } =>
  JSON.parse(
    readFileSync(
      fileURLToPath(new URL(`../../${name.replace("@eolent/", "")}/package.json`, import.meta.url)),
      "utf8",
    ),
  ) as { dependencies?: Record<string, string> };

describe.each(["oidc", "own"] as const)("the lock file of a web project (%s sign-in)", (auth) => {
  const files = project(auth);
  const lock = JSON.parse(text(files, "package-lock.json")) as Lock;
  const manifest = JSON.parse(text(files, "package.json")) as Manifest;

  it("is version 3 and names the project", () => {
    expect(lock.lockfileVersion).toBe(3);
    expect(lock.name).toBe(manifest.name);
    expect(lock.packages[""]?.dependencies).toEqual(manifest.dependencies);
    expect(lock.packages[""]?.devDependencies).toEqual(manifest.devDependencies);
  });

  it("pins every direct dependency at the version the package.json asks for", () => {
    for (const [name, spec] of Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })) {
      expect(lock.packages[`node_modules/${name}`]?.version, name).toBe(spec);
    }
  });

  it("holds each @eolent package at the project's version, with the dependencies it declares in this workspace", () => {
    const eolent = Object.entries(lock.packages).filter(([path]) => path.startsWith("node_modules/@eolent/"));
    expect(eolent.length).toBeGreaterThan(0);
    for (const [path, entry] of eolent) {
      const name = path.replace("node_modules/", "");
      expect(entry.version, name).toBe(version);
      expect(entry.resolved, name).toBeUndefined();
      const declared = Object.fromEntries(
        Object.entries(workspace(name).dependencies ?? {}).map(([dependency, spec]) => [
          dependency,
          spec === "workspace:*" ? version : spec,
        ]),
      );
      expect(entry.dependencies ?? {}, name).toEqual(declared);
    }
  });

  it("has no entry that the project's dependencies do not reach", () => {
    const roots = Object.keys({ ...manifest.dependencies, ...manifest.devDependencies });
    const reached = reachable(lock.packages, roots);
    const extra = Object.keys(lock.packages).filter(
      (path) => path !== "" && !reached.has(path) && lock.packages[path]?.inBundle !== true,
    );
    expect(extra).toEqual([]);
  });

  it("takes every other package from the npm registry with a sha512 hash", () => {
    for (const [path, entry] of Object.entries(lock.packages)) {
      if (path === "" || path.startsWith("node_modules/@eolent/") || entry.inBundle === true) continue;
      expect(entry.resolved, path).toMatch(/^https:\/\/registry\.npmjs\.org\//);
      expect(entry.integrity, path).toMatch(/^sha512-/);
    }
  });
});

/** The entries the named root dependencies reach, through dependencies, optional dependencies and peers that are not optional, resolved as npm does (the nearest node_modules up the path). */
function reachable(packages: Record<string, Entry>, roots: readonly string[]): Set<string> {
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
