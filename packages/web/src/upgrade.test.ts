import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli.ts";
import { webFiles } from "./template.ts";
import type { WebOptions } from "./template.ts";
import {
  lineDiff,
  movePins,
  npmCommand,
  pinnedVersion,
  reportScreens,
  screenFindings,
  settingsFile,
  withScreenCheck,
} from "./upgrade.ts";
import type { OldRenderer } from "./upgrade.ts";

const OLD = "0.2.0-alpha.8";
const NEW = "0.2.0-alpha.10";
const settings = { name: "Tickets", auth: "oidc", apiUrl: "http://localhost:5000" } as const;

/**
 * The template of an earlier version: today's files at the old version, with a README line the new template changed,
 * a file the new template removed, and without one the new template added.
 */
function oldTemplate(options: WebOptions): Map<string, string> {
  const files = webFiles(options);
  const readme = files.get("README.md") ?? "";
  files.set("README.md", readme + "\nAn old line of the template.\n");
  files.set("src/legacy.ts", "export const legacy = 1;\n");
  files.delete("Caddyfile");
  return files;
}

const writeTree = (folder: string, files: ReadonlyMap<string, string>): void => {
  for (const [path, text] of files) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
};

/** Stands in for `npm exec @eolent/web@<old> -- eolent-web add`; counts its calls. */
const calls: string[] = [];
const fakeNpm: OldRenderer = (version, given, folder) => {
  calls.push(version);
  writeTree(folder, oldTemplate({ ...given, eolentVersion: version }));
};

describe("eolent-web upgrade", () => {
  let root = "";
  let out = "";
  let err = "";
  const web = (): string => join(root, "web");
  const read = (path: string): string => readFileSync(join(web(), path), "utf8");
  const upgrade = (...args: string[]): Promise<number> =>
    main(["upgrade", "--web", web(), "--eolent-version", NEW, ...args], fakeNpm);

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "eolent-web-upgrade-test-"));
    out = "";
    err = "";
    calls.length = 0;
    vi.spyOn(process.stdout, "write").mockImplementation((text) => {
      out += String(text);
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation((text) => {
      err += String(text);
      return true;
    });
    // An application that `add` of the old version wrote, with its record.
    writeTree(web(), oldTemplate({ ...settings, eolentVersion: OLD }));
    writeFileSync(join(web(), settingsFile), JSON.stringify({ ...settings, eolentVersion: OLD }));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  it("replaces unchanged files, writes added ones, leaves edited and removed ones, and moves the pins", async () => {
    const edited = read("README.md") + "Our own notes.\n";
    writeFileSync(join(web(), "README.md"), edited);
    const code = await upgrade("--json");
    const report = JSON.parse(out) as {
      ok: boolean;
      steps: { target: string; status: string; detail?: string }[];
    };
    expect(code).toBe(3);
    expect(report.ok).toBe(true);
    expect(calls).toEqual([OLD]);
    const fresh = webFiles({ ...settings, eolentVersion: NEW });
    expect(read("Caddyfile")).toBe(fresh.get("Caddyfile"));
    // The edited file is not touched; the removed one is not deleted; both are listed.
    expect(read("README.md")).toBe(edited);
    expect(read("src/legacy.ts")).toBe("export const legacy = 1;\n");
    const status = (path: string): string | undefined =>
      report.steps.find((s) => s.target === join(web(), path))?.status;
    expect(status("README.md")).toBe("left");
    expect(status("src/legacy.ts")).toBe("left");
    expect(status("Caddyfile")).toBe("done");
    expect(pinnedVersion(read("package.json"))).toBe(NEW);
    expect(JSON.parse(read(settingsFile))).toEqual({ ...settings, eolentVersion: NEW });
  });

  it("keeps, without listing, an edited file the template did not change, and finishes with 0", async () => {
    rmSync(join(web(), "src/legacy.ts"));
    const edited = read("vite.config.ts") + "// the application's own line\n";
    writeFileSync(join(web(), "vite.config.ts"), edited);
    expect(await upgrade("--json")).toBe(0);
    const report = JSON.parse(out) as { steps: { target: string }[] };
    expect(read("vite.config.ts")).toBe(edited);
    expect(report.steps.some((s) => s.target === join(web(), "vite.config.ts"))).toBe(false);
    expect(read("README.md")).toBe(webFiles({ ...settings, eolentVersion: NEW }).get("README.md"));
  });

  it("lists the template's change to an edited file as a diff", async () => {
    writeFileSync(join(web(), "README.md"), read("README.md") + "Our own notes.\n");
    expect(await upgrade("--json")).toBe(3);
    const report = JSON.parse(out) as { steps: { target: string; detail?: string }[] };
    const readme = report.steps.find((s) => s.target === join(web(), "README.md"));
    expect(readme?.detail).toContain("-An old line of the template.");
  });

  it("finishes with 0 when nothing was edited", async () => {
    rmSync(join(web(), "src/legacy.ts"));
    expect(await upgrade()).toBe(0);
    expect(err).toBe("");
    expect(out).toContain("next: cd ");
  });

  it("refuses equal versions without changing anything, and says to pass --from", async () => {
    const before = read("README.md");
    expect(await main(["upgrade", "--web", web(), "--eolent-version", OLD], fakeNpm)).toBe(2);
    expect(err).toContain("--from");
    expect(calls).toEqual([]);
    expect(read("README.md")).toBe(before);
  });

  it("takes --from over the record when the pins were moved by hand", async () => {
    writeFileSync(join(web(), "package.json"), movePins(read("package.json"), NEW));
    writeFileSync(join(web(), settingsFile), JSON.stringify({ ...settings, eolentVersion: NEW }));
    expect(await upgrade()).toBe(2);
    expect(await upgrade("--from", OLD)).toBe(3);
    expect(calls).toEqual([OLD]);
  });

  it("reads the old version from the pins and asks for the parameters of a project made before the record", async () => {
    rmSync(join(web(), settingsFile));
    expect(await upgrade()).toBe(2);
    expect(err).toContain("--name, --auth, --api-url needed");
    expect(calls).toEqual([]);
    expect(await upgrade("--name", "Tickets", "--auth", "oidc", "--api-url", "http://localhost:5000")).toBe(
      3,
    );
    expect(calls).toEqual([OLD]);
    expect(JSON.parse(read(settingsFile))).toEqual({ ...settings, eolentVersion: NEW });
  });

  it("refuses an old version that is not a version, such as a workspace pin, before npm runs", async () => {
    rmSync(join(web(), settingsFile));
    writeFileSync(join(web(), "package.json"), movePins(read("package.json"), "workspace:*"));
    expect(await upgrade("--name", "Tickets", "--auth", "oidc", "--api-url", "http://localhost:5000")).toBe(
      2,
    );
    expect(err).toContain("workspace:*");
    expect(calls).toEqual([]);
  });

  it("takes a Compose service name and an IPv6 address as the API host", async () => {
    for (const apiUrl of ["http://my_api:8080", "http://[::1]:5000/api"]) {
      writeFileSync(join(web(), settingsFile), JSON.stringify({ ...settings, apiUrl, eolentVersion: OLD }));
      // Accepted: the run plans its steps (the address differs from the project's files, so some are listed).
      expect(await upgrade("--dry-run")).not.toBe(2);
    }
    expect(err).not.toContain("--api-url");
  });

  it("refuses a record whose API address holds characters a shell reads, before npm runs", async () => {
    writeFileSync(
      join(web(), settingsFile),
      JSON.stringify({ ...settings, apiUrl: "http://localhost:5000&calc", eolentVersion: OLD }),
    );
    expect(await upgrade()).toBe(2);
    expect(err).toContain("--api-url");
    expect(calls).toEqual([]);
  });

  it("writes nothing in a dry run", async () => {
    const before = read("README.md");
    expect(await upgrade("--dry-run")).toBe(3);
    expect(read("README.md")).toBe(before);
    expect(existsSync(join(web(), "Caddyfile"))).toBe(false);
    expect(pinnedVersion(read("package.json"))).toBe(OLD);
    expect(out).toContain("planned");
  });

  it("writes nothing when the old template cannot be rendered", async () => {
    const before = read("README.md");
    const failing: OldRenderer = () => {
      throw new Error("the npm registry is not reachable");
    };
    expect(await main(["upgrade", "--web", web(), "--eolent-version", NEW], failing)).toBe(1);
    expect(err).toContain("not reachable");
    expect(read("README.md")).toBe(before);
    expect(pinnedVersion(read("package.json"))).toBe(OLD);
  });
  it("runs the screen check in report mode and lists the screens to move while the application still has plain lists or tables", async () => {
    mkdirSync(join(web(), "src/modules/envs"), { recursive: true });
    writeFileSync(
      join(web(), "src/modules/envs/detail.tsx"),
      "export const Detail = () => <dl><dt>Name</dt><dd>a</dd></dl>;\n",
    );
    const code = await upgrade("--json");
    const report = JSON.parse(out) as { steps: { action: string; status: string; detail?: string }[] };
    expect(code).toBe(3);
    expect(read("package.json")).toContain('"test": "node scripts/check-screens.mjs --report && vitest run"');
    const check = report.steps.find((step) => step.action === "check");
    expect(check?.status).toBe("left");
    expect(check?.detail).toContain("src/modules/envs/detail.tsx: a plain <dl>");
    expect(check?.detail).toContain("src/modules/envs/detail.tsx: a plain <dd>");
  });

  it("lists the screens and sets report mode in a package.json the upgrade leaves alone", async () => {
    mkdirSync(join(web(), "src/modules/envs"), { recursive: true });
    writeFileSync(join(web(), "src/modules/envs/list.tsx"), "export const L = () => <table />;\n");
    // Edited by hand where the template changes it: the plan leaves it for a merge, with the pins moved.
    const edited = read("package.json").replace(
      '"private": true',
      '"private": true,\n  "description": "ours"',
    );
    writeFileSync(join(web(), "package.json"), edited);
    const code = await upgrade("--json");
    const report = JSON.parse(out) as { steps: { action: string; detail?: string }[] };
    expect(code).toBe(3);
    expect(read("package.json")).toContain("check-screens.mjs --report");
    expect(read("package.json")).toContain('"description": "ours"');
    expect(report.steps.find((step) => step.action === "check")?.detail).toContain(
      "src/modules/envs/list.tsx: a plain <table>",
    );
  });

  it("lists the screens even when the package.json the project ends with has no check yet", () => {
    const plan = { steps: [], writes: new Map<string, string>() };
    const template = '{ "scripts": { "test": "node scripts/check-screens.mjs && vitest run" } }';
    const result = withScreenCheck(
      plan,
      ["src/a.tsx: a plain <dl>"],
      template,
      '{ "scripts": { "test": "vitest run" } }',
    );
    expect(result.reported).toBe(true);
    expect(result.plan.writes.size).toBe(0);
    expect(withScreenCheck(plan, [], template, undefined).reported).toBe(false);
    expect(withScreenCheck(plan, ["x"], '{ "scripts": { "test": "vitest run" } }', undefined).reported).toBe(
      false,
    );
  });

  it("keeps the screen check refusing when every screen uses the parts", async () => {
    await upgrade("--json");
    const report = JSON.parse(out) as { steps: { action: string }[] };
    expect(read("package.json")).toContain('"test": "node scripts/check-screens.mjs && vitest run"');
    expect(report.steps.some((step) => step.action === "check")).toBe(false);
  });
});

describe("eolent-web add", () => {
  it("records its parameters for a later upgrade", async () => {
    const root = mkdtempSync(join(tmpdir(), "eolent-web-add-test-"));
    vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      const web = join(root, "web");
      expect(
        await main([
          "add",
          "--web",
          web,
          "--name",
          "Tickets",
          "--eolent-version",
          OLD,
          "--api-url",
          "http://localhost:5000",
        ]),
      ).toBe(0);
      expect(JSON.parse(readFileSync(join(web, settingsFile), "utf8"))).toEqual({
        ...settings,
        eolentVersion: OLD,
      });
    } finally {
      vi.restoreAllMocks();
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("the screen check", () => {
  const script = fileURLToPath(new URL("../template/scripts/check-screens.mjs", import.meta.url));
  let root = "";
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const run = (...args: string[]): { code: number; out: string } => {
    try {
      const out = execFileSync(process.execPath, [join(root, "scripts/check-screens.mjs"), ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
      return { code: 0, out };
    } catch (error) {
      const failed = error as { status: number; stdout: string };
      return { code: failed.status, out: failed.stdout };
    }
  };
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "eolent-web-screens-test-"));
    mkdirSync(join(root, "scripts"));
    copyFileSync(script, join(root, "scripts/check-screens.mjs"));
    write(
      "src/ok.tsx",
      'import { Detail, DetailList } from "@eolent/ui";\nexport const A = () => <DetailList><Detail label="a">b</Detail></DetailList>;\n',
    );
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("passes screens that use the parts, and leaves tests and generated files alone", () => {
    write("src/a.test.tsx", "export const t = <table />;\n");
    write("src/generated/x.ts", "export const g = '<td>';\n");
    expect(run()).toEqual({ code: 0, out: "" });
  });

  it("refuses a plain description list, a table, a class and a styling import, naming each", () => {
    write(
      "src/bad.tsx",
      'import { cva } from "class-variance-authority";\nexport const B = () => <dl className="x"><dt>a</dt></dl>;\n',
    );
    const { code, out } = run();
    expect(code).toBe(1);
    expect(out.trim().split("\n")).toEqual([
      "src/bad.tsx: a className attribute",
      "src/bad.tsx: an import of class-variance-authority",
      "src/bad.tsx: a plain <dl>",
      "src/bad.tsx: a plain <dt>",
    ]);
  });

  it("lists and passes with --report", () => {
    write("src/bad.tsx", "export const B = () => <table><tr><td>a</td></tr></table>;\n");
    const { code, out } = run("--report");
    expect(code).toBe(0);
    expect(out).toContain("src/bad.tsx: a plain <table>");
    expect(out).toContain("reported, not failed");
  });

  it("finds what upgrade finds, and report mode is set once", () => {
    write("src/bad.tsx", "export const B = () => <dl />;\n");
    expect(screenFindings(root)).toEqual(["src/bad.tsx: a plain <dl>"]);
    const json = '{ "scripts": { "test": "node scripts/check-screens.mjs && vitest run" } }';
    expect(reportScreens(json)).toBe(
      '{ "scripts": { "test": "node scripts/check-screens.mjs --report && vitest run" } }',
    );
    expect(reportScreens(reportScreens(json))).toBe(reportScreens(json));
  });
});

describe("the line diff", () => {
  it("shows the changed lines with two lines of context", () => {
    expect(lineDiff("a\nb\nc\nd\ne\nf\ng", "a\nb\nc\nD\ne\nf\ng")).toBe(" b\n c\n-d\n+D\n e\n f");
  });
});

describe("how npm is started", () => {
  it("runs npm itself where it is an executable", () => {
    expect(npmCommand("linux", {}, () => false)).toEqual({ file: "npm", prefix: [] });
  });

  it("runs npm-cli.js under this Node on Windows, with no shell", () => {
    const cli = "C:/tools/npm/bin/npm-cli.js";
    expect(npmCommand("win32", { npm_execpath: cli }, (path) => path === cli)).toEqual({
      file: process.execPath,
      prefix: [cli],
    });
  });

  it("says to use npx on Windows when npm-cli.js is nowhere", () => {
    expect(() => npmCommand("win32", {}, () => false)).toThrow(/npx/);
  });
});
