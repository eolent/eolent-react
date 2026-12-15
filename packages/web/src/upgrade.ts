// `eolent-web upgrade`: brings a later web template into an application that `add` wrote earlier (list page plan, L1g).
// The template is rendered twice, at the application's old version and at the new one, with the application's
// parameters; a file the application never edited is replaced, an edited one is left and listed with the change the
// new template makes to it. The `@eolent/*` pins of package.json move to the new version in every case.
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { webFiles } from "./template.ts";
import type { WebOptions } from "./template.ts";

/** What `add` records in the web project, so that `upgrade` needs no options. */
export const settingsFile = "eolent-web.json";

/** The files `upgrade` never compares: its own record, and the lock file, which `npm install` writes after the pins move. */
const notCompared = new Set([settingsFile, "package-lock.json"]);

/** Writes the record of the parameters `add` used (and the version the template is at) into the web project. */
export function writeSettings(folder: string, settings: WebOptions): void {
  const { name, auth, apiUrl, eolentVersion } = settings;
  writeFileSync(
    join(folder, settingsFile),
    JSON.stringify({ name, auth, apiUrl, eolentVersion }, null, 2) + "\n",
  );
}

/** The record of a web project, or undefined when `add` was older than the record. */
export function readSettings(
  folder: string,
): { readonly [K in keyof WebOptions]?: WebOptions[K] | undefined } | undefined {
  const path = join(folder, settingsFile);
  if (!existsSync(path)) return undefined;
  const value = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  const text = (key: string): string | undefined => (typeof value[key] === "string" ? value[key] : undefined);
  const auth = text("auth");
  return {
    ...(text("name") === undefined ? {} : { name: text("name") }),
    ...(auth === "oidc" || auth === "own" || auth === "proxy" ? { auth } : {}),
    ...(text("apiUrl") === undefined ? {} : { apiUrl: text("apiUrl") }),
    ...(text("eolentVersion") === undefined ? {} : { eolentVersion: text("eolentVersion") }),
  };
}

/** The one version of the `@eolent/*` pins of package.json; undefined when there is none, an error when they differ. */
export function pinnedVersion(packageJson: string): string | undefined {
  const value = JSON.parse(packageJson) as Record<string, unknown>;
  const versions = new Set<string>();
  for (const key of ["dependencies", "devDependencies"]) {
    const deps = value[key];
    if (typeof deps !== "object" || deps === null) continue;
    for (const [name, version] of Object.entries(deps as Record<string, unknown>))
      if (name.startsWith("@eolent/") && typeof version === "string") versions.add(version);
  }
  if (versions.size > 1)
    throw new Error(`the @eolent/* pins of package.json differ (${[...versions].join(", ")}); pass --from`);
  return [...versions][0];
}

/** package.json with every `@eolent/*` pin at [version], the rest of the text as it was. */
export function movePins(packageJson: string, version: string): string {
  return packageJson.replace(/("@eolent\/[a-z0-9-]+"\s*:\s*")[^"]*(")/g, `$1${version}$2`);
}

/**
 * How npm is started without a shell: `npm` itself where it is an executable, and on Windows npm's `npm-cli.js` under
 * this Node (the one npx names in `npm_execpath`, else the one installed beside node.exe).
 */
export function npmCommand(
  platform: string = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  exists: (path: string) => boolean = existsSync,
): { readonly file: string; readonly prefix: readonly string[] } {
  if (platform !== "win32") return { file: "npm", prefix: [] };
  const candidates = [
    ...(env.npm_execpath?.endsWith("npm-cli.js") === true ? [env.npm_execpath] : []),
    join(dirname(process.execPath), "node_modules", "npm", "bin", "npm-cli.js"),
  ];
  const cli = candidates.find((path) => exists(path));
  if (cli === undefined)
    throw new Error(
      "npm's npm-cli.js was not found beside node.exe; run the command through npx (npx @eolent/web upgrade ...)",
    );
  return { file: process.execPath, prefix: [cli] };
}

/** Renders the template of an older `@eolent/web` into [folder] (a folder that does not exist yet). */
export type OldRenderer = (
  version: string,
  settings: Omit<WebOptions, "eolentVersion">,
  folder: string,
  cwd: string,
) => void;

/** The old template, written by the `add` of that published version through npm: every version can write its own. */
export const renderWithNpm: OldRenderer = (version, settings, folder, cwd) => {
  // Found before the call, so that its message (run through npx) is the one the person reads.
  const npm = npmCommand();
  try {
    // No shell: on Windows npm is a .cmd file, so its JavaScript entry point runs under this Node instead, and no
    // argument (a folder with a space, a value of the record) is ever read by cmd.exe. The application's folder is the
    // working folder, so its .npmrc (a company mirror) is used.
    execFileSync(
      npm.file,
      [
        ...npm.prefix,
        "exec",
        "--yes",
        `--package=@eolent/web@${version}`,
        "--",
        "eolent-web",
        "add",
        "--web",
        folder,
        "--name",
        settings.name,
        "--eolent-version",
        version,
        "--api-url",
        settings.apiUrl,
        "--auth",
        settings.auth,
      ],
      { cwd, stdio: ["ignore", "ignore", "pipe"] },
    );
  } catch (error) {
    const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim() ?? "";
    throw new Error(
      `the template of @eolent/web ${version} was not rendered: it is read from the npm registry (or the mirror of the project's .npmrc)` +
        (stderr === "" ? "" : `; npm said: ${stderr.slice(-400)}`),
      { cause: error },
    );
  }
};

const walk = (root: string, folder = root): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(root, path) : [relative(root, path).split("\\").join("/")];
  });

/** One file's outcome: written (replaced or added), already the new one, edited where the template did not change (kept), left for a hand merge, or skipped. */
export interface UpgradeStep {
  readonly path: string;
  readonly status: "replaced" | "added" | "current" | "kept" | "left" | "skipped";
  readonly detail?: string;
}

export interface UpgradePlan {
  readonly steps: readonly UpgradeStep[];
  /** The files to write, by path relative to the web project. */
  readonly writes: ReadonlyMap<string, string>;
}

/**
 * Compares the application's files with the template at the old version ([before]) and at the new one ([after]),
 * file by file; nothing is written here. package.json moves its `@eolent/*` pins to [version] even when it is left.
 */
export function planUpgrade(
  current: (path: string) => string | undefined,
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
  version: string,
): UpgradePlan {
  const steps: UpgradeStep[] = [];
  const writes = new Map<string, string>();
  const paths = [...new Set([...before.keys(), ...after.keys()])].filter((p) => !notCompared.has(p)).sort();
  for (const path of paths) {
    const old = before.get(path);
    const next = after.get(path);
    const original = current(path);
    const mine = original !== undefined && path === "package.json" ? movePins(original, version) : original;
    if (next === undefined) {
      // A file the new template no longer has is never deleted: it may hold the application's own work.
      if (original !== undefined)
        steps.push({
          path,
          status: "left",
          detail: "the new template no longer has this file; delete it if nothing uses it",
        });
      continue;
    }
    if (original === undefined || mine === undefined) {
      if (old === undefined) {
        writes.set(path, next);
        steps.push({ path, status: "added" });
      } else steps.push({ path, status: "skipped", detail: "the application deleted it" });
      continue;
    }
    if (mine === next) {
      if (mine !== original) writes.set(path, mine);
      steps.push({ path, status: "current" });
    } else if (old !== undefined && old === next) {
      // The template did not change this file between the versions: the application's edit stays, nothing to merge.
      if (mine !== original) writes.set(path, mine);
      steps.push({ path, status: "kept" });
    } else if (old !== undefined && original === old) {
      writes.set(path, next);
      steps.push({ path, status: "replaced" });
    } else {
      if (mine !== original) writes.set(path, mine);
      steps.push({
        path,
        status: "left",
        detail:
          old === undefined
            ? "the application has its own file where the new template adds one; the template's file:\n" +
              next
            : "edited by the application; apply the template's change by hand:\n" + lineDiff(old, next),
      });
    }
  }
  return { steps, writes };
}

/** A unified diff of two texts, two lines of context, without file headers. */
export function lineDiff(a: string, b: string): string {
  const x = a.split("\n");
  const y = b.split("\n");
  // The longest common subsequence of each pair of suffixes, in one flat table, so the walk below goes forwards.
  const width = y.length + 1;
  const table = new Int32Array((x.length + 1) * width);
  const lcs = (i: number, j: number): number => table[i * width + j] ?? 0;
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      table[i * width + j] = x[i] === y[j] ? lcs(i + 1, j + 1) + 1 : Math.max(lcs(i + 1, j), lcs(i, j + 1));
  const ops: { kind: " " | "-" | "+"; line: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      ops.push({ kind: " ", line: x[i] ?? "" });
      i++;
      j++;
    } else if (i < x.length && (j >= y.length || lcs(i + 1, j) >= lcs(i, j + 1))) {
      // A removed line comes before the line that replaces it, as in a unified diff.
      ops.push({ kind: "-", line: x[i] ?? "" });
      i++;
    } else {
      ops.push({ kind: "+", line: y[j] ?? "" });
      j++;
    }
  }
  const context = 2;
  const shown = ops.map((_, at) =>
    ops.slice(Math.max(0, at - context), at + context + 1).some((near) => near.kind !== " "),
  );
  const out: string[] = [];
  ops.forEach((op, at) => {
    if (!shown[at]) {
      if (out.at(-1) !== "...") out.push("...");
      return;
    }
    out.push(op.kind + op.line);
  });
  while (out[0] === "...") out.shift();
  while (out.at(-1) === "...") out.pop();
  return out.join("\n");
}

/** The files of the template rendered by an older version, without the record that version's `add` may write. */
export function renderOld(
  render: OldRenderer,
  version: string,
  settings: Omit<WebOptions, "eolentVersion">,
  cwd: string,
): Map<string, string> {
  const scratch = mkdtempSync(join(tmpdir(), "eolent-web-upgrade-"));
  try {
    const folder = join(scratch, "web");
    render(version, settings, folder, cwd);
    if (!existsSync(join(folder, "package.json")))
      throw new Error(`@eolent/web ${version} wrote no web project`);
    return new Map(walk(folder).map((path) => [path, readFileSync(join(folder, path), "utf8")]));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

/** Writes the planned files; only called once both renderings and the comparison have succeeded. */
export function applyUpgrade(folder: string, plan: UpgradePlan): void {
  for (const [path, text] of plan.writes) {
    const target = join(folder, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

/** The template at [version], as the running package writes it. */
export const renderNew = (
  settings: Omit<WebOptions, "eolentVersion">,
  version: string,
): Map<string, string> => webFiles({ ...settings, eolentVersion: version });

/** The screen check of the template (record page plan, decision 8): `npm test` runs it, refusing; `--report` makes it list and pass. */
const screenCheck = "node scripts/check-screens.mjs";

/**
 * What the template's `scripts/check-screens.mjs` would refuse in the sources of [folder]/src (tests and src/generated
 * left out), one line per finding: a class or style attribute, a styling import, a plain description list or table.
 * The same rules as the script, so `upgrade` can tell before the application's tests run.
 */
export function screenFindings(folder: string): string[] {
  const src = join(folder, "src");
  if (!existsSync(src)) return [];
  const found: string[] = [];
  const names = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !/^generated[\\/]/.test(name))
    .sort();
  for (const name of names) {
    const source = readFileSync(join(src, name), "utf8");
    const at = `src/${name.replaceAll("\\", "/")}`;
    for (const match of source.matchAll(/(?<![\w$.-])(className|class|style)=[{"']/g))
      found.push(`${at}: a ${match[1] ?? ""} attribute`);
    for (const match of source.matchAll(
      /(?:from|import)\s+["'](tailwindcss|tailwind-merge|class-variance-authority)(?:\/[^"']*)?["']/g,
    ))
      found.push(`${at}: an import of ${match[1] ?? ""}`);
    for (const match of source.matchAll(/<(dl|dt|dd|table|thead|tbody|tfoot|tr|th|td)(?=[\s>/])/g))
      found.push(`${at}: a plain <${match[1] ?? ""}>`);
  }
  return found;
}

/** package.json with the screen check of its `test` script in report mode; the text as it was when it has no refusing check. */
export function reportScreens(packageJson: string): string {
  return packageJson.replace(
    new RegExp(`(${screenCheck.replaceAll(".", "\\.")})(?! --report)`),
    `$1 --report`,
  );
}

/**
 * After the plan: when the new template's package.json has the screen check and the application still has screens it
 * refuses, the screens are reported (a hand step: exit 3), whether or not the upgrade writes package.json. The
 * package.json the project ends with (the one the plan writes, else the one on disk, [current]) runs the check with
 * `--report` when it has the refusing check, so the upgrade does not leave the tests failing; a package.json left for
 * a hand merge without the check is the person's to merge, with `--report` while screens are listed.
 */
export function withScreenCheck(
  plan: UpgradePlan,
  findings: readonly string[],
  templatePackageJson: string | undefined,
  current: string | undefined,
): { readonly plan: UpgradePlan; readonly reported: boolean } {
  if (findings.length === 0 || templatePackageJson?.includes(screenCheck) !== true)
    return { plan, reported: false };
  const ending = plan.writes.get("package.json") ?? current;
  if (ending?.includes(screenCheck) !== true) return { plan, reported: true };
  const reported = reportScreens(ending);
  if (reported === ending) return { plan, reported: true };
  const writes = new Map(plan.writes);
  writes.set("package.json", reported);
  return { plan: { steps: plan.steps, writes }, reported: true };
}
