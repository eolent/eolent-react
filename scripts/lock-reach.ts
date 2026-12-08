// Which entries of a package-lock.json the root's dependencies reach. Shared by scripts/web-template-lock.ts, which writes the web
// project template's lock file, and packages/web/src/template-lock.test.ts, which checks it. Kept out of packages/web/src so the package does not ship it.

/** The parts of a lock file entry that name other packages. */
export interface LockEntry {
  readonly dependencies?: Readonly<Record<string, string>>;
  readonly optionalDependencies?: Readonly<Record<string, string>>;
  readonly peerDependencies?: Readonly<Record<string, string>>;
  readonly peerDependenciesMeta?: Readonly<Record<string, { readonly optional?: boolean }>>;
}

/** The entries the named root dependencies reach, through dependencies, optional dependencies and peers that are not optional, resolved as npm does (the nearest node_modules up the path). */
export function reachable(
  packages: Readonly<Record<string, LockEntry>>,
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
