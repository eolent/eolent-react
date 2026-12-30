#!/usr/bin/env node
// eolent-web: the web project of an Eolent application, for any backend. The .NET and Kotlin command lines call it
// (`npx @eolent/web@<version> ...`); it works with what every Eolent host publishes, so the screens never depend on the
// backend's language. Exit codes: 0 done, 1 a step failed, 2 the command line is wrong, 3 (upgrade, soft-delete, import)
// done but files were left for a hand merge. With --json the only output on
// stdout is one report: { command, ok, dryRun, steps: [{ action, target, status, detail? }], error, next? }.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { addToMessages, addToPage } from "./collection-action.ts";
import { parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import {
  Names,
  kebab,
  moduleFolder,
  moduleIndex,
  registerInModule,
  registerModule,
  screenFiles,
} from "./screens.ts";
import { importScreens } from "./import-screens.ts";
import { softDeleteScreens } from "./soft-delete-screens.ts";
import { registerSection, sectionFiles, sectionLines, sectionsOf } from "./sections.ts";
import { addWeb, foreignFolder, webFolderState } from "./template.ts";
import type { WebOptions } from "./template.ts";
import {
  applyUpgrade,
  pinnedVersion,
  planUpgrade,
  readSettings,
  renderNew,
  renderOld,
  renderWithNpm,
  settingsFile,
  writeSettings,
  screenFindings,
  withScreenCheck,
} from "./upgrade.ts";
import type { OldRenderer } from "./upgrade.ts";

interface Step {
  readonly action: string;
  readonly target: string;
  status: string;
  detail?: string;
}

interface Report {
  readonly command: string;
  ok: boolean;
  readonly dryRun: boolean;
  readonly steps: Step[];
  error: string | null;
  next?: string[];
}

const usage = `eolent-web <command> [options] [--json] [--dry-run]

  add [--web <folder>] --name <Name> --eolent-version <version> --api-url <url> [--auth oidc|own|proxy]
      Writes the web project (default folder: web) of an application.
  sync --openapi <file or URL> [--web <folder>]
      Writes the host's OpenAPI description to <folder>/openapi/v1.json and generates the typed client from it
      (npm run api:generate; needs npm install in the web project first).
  screens --definition <file> [--web <folder>]
      Writes the screens of an entity (list, create form, detail, texts, tests) from an entity definition (the JSON that
      the backend's command line writes; definition.schema.json in this package) and registers them in the module and in
      src/modules/index.ts. Never overwrites a file: one with other content stops the command before anything is written.
      With definitionVersion 2 it reads the module's other definitions in the same folder: under the detail of an entity
      go the sections of the entities that refer to it (their list, a form that adds one, Remove), once both have screens.
  collection-action --definition <file> --verb <Verb> --route <route> [--body none|empty] [--web <folder>]
      Adds a button for an action on the whole collection (POST /api/v1/<plural>/actions/<route>) to the list page that
      screens wrote for the entity: a CollectionAction at the marker of its actions, and its two texts. --body empty sends {}
      (the request has a body of optional properties). The page must have the marker; one that does not is left as it is.
  soft-delete --definition <file> [--web <folder>]
      Brings the screens that screens wrote for an entity whose delete was for good to the soft delete its definition now
      says (softDelete): the removal's question, Undo, the Deleted view and the tests. Edits of your own are kept; a file
      edited where the soft delete changes it is left and listed (exit code 3). The command line calls it from
      entity soft-delete; a repeat changes nothing.
  import --definition <file> [--web <folder>]
      Puts Import from Excel into the screens that screens wrote for an entity that had no import when they were written
      (its definition now says import): the button of the list, the import's file and its test. Edits of your own are kept;
      a screen changed where the button goes is left and listed, and nothing is written (exit code 3). A screen that has
      the import's file is left alone. The command line calls it from import add and web sync; a repeat changes nothing.
  upgrade [--web <folder>] --eolent-version <version> [--from <version>] [--name <Name> --auth oidc|own|proxy --api-url <url>]
      Moves the @eolent/* pins to <version> and brings the template of that version into the web project: a file the
      project never edited is replaced, a new one is written, an edited one is left and listed with the template's change.
      The old template is rendered by @eolent/web of the old version through npm (the registry or the .npmrc mirror).
      The old version is --from, else the one in ${settingsFile}, else the @eolent/* pins. The parameters are read from
      ${settingsFile} (which add writes); a project made before it passes --name, --auth and --api-url once.

Exit codes: 0 done, 1 a step failed, 2 the command line is wrong (or the versions are equal), 3 done but edited files
were left for a hand merge (soft-delete, import and upgrade).
`;

class UsageError extends Error {}

function parse(argv: readonly string[]): {
  command: string;
  options: Map<string, string>;
  flags: Set<string>;
} {
  const [command, ...rest] = argv;
  const options = new Map<string, string>();
  const flags = new Set<string>();
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i] ?? "";
    if (word === "--json" || word === "--dry-run" || word === "--help") flags.add(word);
    else if (word.startsWith("--") && i + 1 < rest.length && !(rest[i + 1] ?? "").startsWith("--"))
      options.set(word.slice(2), rest[++i] ?? "");
    else throw new UsageError(`unknown or incomplete option ${word}`);
  }
  if (command === undefined) throw new UsageError("no command given");
  return { command, options, flags };
}

const required = (options: Map<string, string>, name: string): string => {
  const value = options.get(name);
  if (value === undefined || value === "") throw new UsageError(`--${name} is required`);
  return value;
};

const checkAuth = (auth: string): WebOptions["auth"] => {
  if (auth !== "oidc" && auth !== "own" && auth !== "proxy")
    throw new UsageError("--auth is oidc, own or proxy");
  return auth;
};

// The name goes into the page title, package.json and TypeScript: an application name, as both command lines make it.
const checkName = (name: string): string => {
  if (!/^[A-Z][A-Za-z0-9]*$/.test(name))
    throw new UsageError("--name must be PascalCase (letters and digits, a capital first)");
  return name;
};

// Each backend listens on its own port (.NET 5000, Kotlin 8081): the calling command line says which.
// A host (a name, which may hold `_` as a Compose service does, or an IPv6 address in brackets), a port and a path only:
// no query and none of the characters a shell gives a meaning to.
const checkApiUrl = (apiUrl: string): string => {
  if (!/^https?:\/\/([A-Za-z0-9._-]+|\[[0-9A-Fa-f:.]+\])(:\d+)?(\/[A-Za-z0-9._~/-]*)?$/.test(apiUrl))
    throw new UsageError(
      "--api-url must be an http or https URL of a host, a port and a path (such as http://localhost:5000)",
    );
  return apiUrl;
};

// The version goes into package.json: a semantic version, nothing that could break the JSON.
const isVersion = (version: string): boolean => /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version);

const checkVersion = (version: string, option = "eolent-version"): string => {
  if (!isVersion(version)) throw new UsageError(`--${option} must be a version such as 0.2.0-alpha.4`);
  return version;
};

function add(report: Report, options: Map<string, string>): void {
  const folder = resolve(options.get("web") ?? "web");
  const auth = checkAuth(options.get("auth") ?? "oidc");
  const name = checkName(required(options, "name"));
  const apiUrl = checkApiUrl(required(options, "api-url"));
  const eolentVersion = checkVersion(required(options, "eolent-version"));
  const settings = { name, eolentVersion, apiUrl, auth } as const;
  const next = [`cd ${folder} && npm install`, "eolent-web sync --openapi <the host's /openapi/v1.json>"];
  if (report.dryRun) {
    // The same checks as the real run: a dry run that plans what the run would refuse would be a wrong answer.
    const state = webFolderState(folder);
    if (state === "foreign") throw new Error(foreignFolder(folder));
    report.steps.push({
      action: "edit",
      target: folder,
      status: state === "exists" ? "skipped" : "planned",
      ...(state === "exists" ? { detail: "the web project already exists" } : {}),
    });
    report.next = next;
    return;
  }
  const result = addWeb(folder, settings);
  // The record of the parameters, so that `upgrade` needs no options later.
  if (result === "written") writeSettings(folder, settings);
  report.steps.push({
    action: "edit",
    target: folder,
    status: result === "written" ? "done" : "skipped",
    ...(result === "exists" ? { detail: "the web project already exists" } : {}),
  });
  report.next = next;
}

async function sync(report: Report, options: Map<string, string>): Promise<void> {
  const folder = resolve(options.get("web") ?? "web");
  const source = required(options, "openapi");
  if (!existsSync(join(folder, "package.json")))
    throw new Error(`there is no web project at ${folder}: write it with eolent-web add first`);
  if (!report.dryRun && !existsSync(join(folder, "node_modules", "openapi-typescript"))) {
    throw new Error(
      `the web project has no installed dependencies: run npm install in ${folder}, then sync again`,
    );
  }
  const target = join(folder, "openapi", "v1.json");
  const text = await readDescription(source);
  if (report.dryRun) {
    report.steps.push({ action: "edit", target, status: "planned" });
    report.steps.push({ action: "run", target: "npm run api:generate", status: "planned" });
    return;
  }
  // Each step is reported when it has happened, so a failed generation is not reported as done.
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, text.endsWith("\n") ? text : text + "\n");
  report.steps.push({ action: "edit", target, status: "done" });
  const generate: Step = { action: "run", target: "npm run api:generate", status: "failed" };
  report.steps.push(generate);
  try {
    // npm is a .cmd file on Windows, which Node starts only through a shell.
    execFileSync("npm", ["run", "api:generate"], {
      cwd: folder,
      stdio: ["ignore", "ignore", "pipe"],
      shell: process.platform === "win32",
    });
  } catch (error) {
    const stderr = (error as { stderr?: Buffer }).stderr?.toString().trim() ?? "";
    generate.detail = stderr.slice(-600) || "npm run api:generate failed";
    throw new Error("the typed client was not generated; the description was written to " + target, {
      cause: error,
    });
  }
  generate.status = "done";
  report.next = [`cd ${folder} && npm run typecheck`];
}

/** The description from a file or a URL, checked to be JSON; a URL that does not answer 200 is an error, not a description. */
async function readDescription(source: string): Promise<string> {
  let text: string;
  if (/^https?:\/\//.test(source)) {
    // A host that does not answer stops the command with a message, not a hang.
    const response = await fetch(source, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok)
      throw new Error(`${source} answered ${String(response.status)}, not the API description`);
    text = await response.text();
  } else {
    text = readFileSync(source, "utf8");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`${source} is not JSON, so not an API description`);
  }
  // Checked before anything is written, so a wrong document never replaces the project's description.
  const document = (typeof parsed === "object" && parsed !== null ? parsed : {}) as Record<string, unknown>;
  if (typeof document.openapi !== "string" || typeof document.paths !== "object" || document.paths === null) {
    throw new Error(`${source} is not an OpenAPI description (it needs openapi and paths)`);
  }
  return text;
}

function screens(report: Report, options: Map<string, string>): void {
  const folder = resolve(options.get("web") ?? "web");
  const definitionPath = required(options, "definition");
  const definition = parseDefinition(JSON.parse(readFileSync(definitionPath, "utf8")) as unknown);
  const modules = join(folder, "src", "modules");
  if (!existsSync(join(modules, "index.ts")))
    throw new Error(
      `${modules}/index.ts is missing: the screens go into a web project made by eolent-web add`,
    );
  const module = join(modules, moduleFolder(definition.module));
  const writes = new Map<string, string>();
  for (const file of screenFiles(definition)) writes.set(join(module, file.path), file.text);
  const index = join(module, "index.ts");
  writes.set(
    index,
    registerInModule(
      existsSync(index) ? readFileSync(index, "utf8") : moduleIndex(definition.module),
      definition,
    ),
  );
  const registry = join(modules, "index.ts");
  writes.set(registry, registerModule(readFileSync(registry, "utf8"), definition.module));
  // The registrations may change; every other file is new or the same, never overwritten.
  const changing = new Set([index, registry]);
  const byHand = childSections(definition, definitionPath, module, writes, changing);
  for (const [path, text] of writes) {
    const exists = existsSync(path);
    const same = exists && readFileSync(path, "utf8") === text;
    const status = same
      ? "skipped"
      : exists && !changing.has(path)
        ? "failed"
        : report.dryRun
          ? "planned"
          : "done";
    report.steps.push({
      action: "edit",
      target: path,
      status,
      ...(status === "failed" ? { detail: "exists with other content; not overwritten" } : {}),
    });
  }
  report.steps.push(...byHand);
  const conflicts = report.steps.filter((s) => s.status === "failed").length;
  if (conflicts > 0) {
    for (const step of report.steps) if (step.status === "done") step.status = "planned";
    throw new Error(`${String(conflicts)} file(s) already exist with other content; nothing was written`);
  }
  if (!report.dryRun) {
    // A write that fails (the disk, permissions) leaves the steps after it "planned": the report says what was written,
    // and a repeat writes the rest (a file that is already the same is skipped).
    const pending = report.steps.filter((s) => s.status === "done");
    for (const step of pending) step.status = "planned";
    for (const step of pending) {
      mkdirSync(dirname(step.target), { recursive: true });
      writeFileSync(step.target, writes.get(step.target) ?? "");
      step.status = "done";
    }
  }
  // The list screens read what each list declares from a generated file that a project written by an earlier version does not produce.
  const script = join(folder, "scripts", "generate-api.mjs");
  const lists = existsSync(script) && !readFileSync(script, "utf8").includes("lists.ts");
  report.next = [
    ...(lists
      ? [
          `replace ${script} with the one of this version of the template (it also writes src/generated/lists.ts, which the list screens read), then run npm run api:generate`,
        ]
      : []),
    ...[...writes.keys()]
      .filter((path) => path.endsWith(".messages.ts"))
      .map((path) => `write the Czech words of toTranslate in ${path}: they are English until you do`),
    `cd ${folder} && npm run typecheck && npm test`,
  ];
}

/** The module's other definitions, beside the given one; one that cannot be read is a step that says so. */
function siblings(definitionPath: string): { others: EntityDefinition[]; unread: Step[] } {
  const folder = dirname(resolve(definitionPath));
  const others: EntityDefinition[] = [];
  const unread: Step[] = [];
  for (const name of readdirSync(folder)
    .filter((n) => n.endsWith(".json"))
    .sort()) {
    if (name === basename(definitionPath)) continue;
    try {
      others.push(parseDefinition(JSON.parse(readFileSync(join(folder, name), "utf8")) as unknown));
    } catch (error) {
      // Another entity's definition that cannot be read stops nothing of this entity's screens; its sections wait,
      // and the report says why.
      unread.push({
        action: "read",
        target: join(folder, name),
        status: "skipped",
        detail: `is not an entity definition that can be read (${error instanceof Error ? error.message : String(error)}); the sections it would give are not written`,
      });
    }
  }
  return { others, unread };
}

/**
 * Version 2: the sections of the entities that refer to this one, and of this one under the entities it refers to,
 * for the pairs whose screens both exist (or are being written). The parent's page gets the section at its markers; a
 * page without them (version 1, or edited) is left as it is, and the returned steps say what to add by hand.
 */
function collectionAction(report: Report, options: Map<string, string>): void {
  const folder = resolve(options.get("web") ?? "web");
  const definition = parseDefinition(
    JSON.parse(readFileSync(required(options, "definition"), "utf8")) as unknown,
  );
  const verb = required(options, "verb");
  const route = required(options, "route");
  const body = options.get("body") ?? "none";
  if (!/^[A-Z][A-Za-z0-9]*$/.test(verb)) throw new UsageError("--verb must be PascalCase");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(route))
    throw new UsageError("--route is lower case words joined by hyphens");
  if (body !== "none" && body !== "empty") throw new UsageError("--body is none or empty");
  const action = { verb, route, body: body === "empty" };
  const names = new Names(definition);
  const module = join(folder, "src", "modules", moduleFolder(definition.module));
  const pagePath = join(module, `${names.file}.tsx`);
  const messagesPath = join(module, `${names.file}.messages.ts`);
  for (const path of [pagePath, messagesPath])
    if (!existsSync(path))
      throw new Error(`${path} is missing: eolent-web screens writes the entity's screens first`);
  const edits = [
    [pagePath, addToPage(readFileSync(pagePath, "utf8"), definition, action)],
    [messagesPath, addToMessages(readFileSync(messagesPath, "utf8"), definition, action)],
  ] as const;
  for (const [path, text] of edits) {
    const same = readFileSync(path, "utf8") === text;
    if (!same && !report.dryRun) writeFileSync(path, text);
    report.steps.push({
      action: "edit",
      target: path,
      status: same ? "skipped" : report.dryRun ? "planned" : "done",
    });
  }
  report.next = [`cd ${folder} && npm run typecheck && npm test`];
}

function softDelete(report: Report, options: Map<string, string>): number {
  const folder = resolve(options.get("web") ?? "web");
  const definition = parseDefinition(
    JSON.parse(readFileSync(required(options, "definition"), "utf8")) as unknown,
  );
  const module = join(folder, "src", "modules", moduleFolder(definition.module));
  const { others, unread } = siblings(required(options, "definition"));
  report.steps.push(...unread);
  const files = softDeleteScreens(definition, module, others);
  for (const file of files) {
    if (file.status === "write" && !report.dryRun) writeFileSync(file.path, file.text ?? "");
    report.steps.push({
      action: "edit",
      target: file.path,
      status: file.status === "write" ? (report.dryRun ? "planned" : "done") : file.status,
      ...(file.detail === undefined ? {} : { detail: file.detail }),
    });
  }
  report.next = [`cd ${folder} && npm run typecheck && npm test`];
  return unread.length > 0 || files.some((f) => f.status === "left") ? 3 : 0;
}

function importButton(report: Report, options: Map<string, string>): number {
  const folder = resolve(options.get("web") ?? "web");
  const definition = parseDefinition(
    JSON.parse(readFileSync(required(options, "definition"), "utf8")) as unknown,
  );
  const module = join(folder, "src", "modules", moduleFolder(definition.module));
  const files = importScreens(definition, module);
  for (const file of files) {
    if (file.status === "write" && !report.dryRun) writeFileSync(file.path, file.text ?? "");
    report.steps.push({
      action: "edit",
      target: file.path,
      status: file.status === "write" ? (report.dryRun ? "planned" : "done") : file.status,
      ...(file.detail === undefined ? {} : { detail: file.detail }),
    });
  }
  report.next = [`cd ${folder} && npm run typecheck && npm test`];
  return files.some((f) => f.status === "left") ? 3 : 0;
}

function childSections(
  definition: EntityDefinition,
  definitionPath: string,
  module: string,
  writes: Map<string, string>,
  changing: Set<string>,
): Step[] {
  if (definition.definitionVersion !== 2) return [];
  const { others, unread } = siblings(definitionPath);
  const page = (entity: string): string => join(module, `${kebab(entity)}.tsx`);
  const hasScreens = (entity: string): boolean => writes.has(page(entity)) || existsSync(page(entity));
  const steps: Step[] = [...unread];
  for (const section of sectionsOf(definition, others)) {
    if (!hasScreens(section.parent.entity) || !hasScreens(section.child.entity)) continue;
    for (const file of sectionFiles(section)) writes.set(join(module, file.path), file.text);
    const parentPage = page(section.parent.entity);
    const text = writes.get(parentPage) ?? readFileSync(parentPage, "utf8");
    const lines = sectionLines(section);
    if (text.includes(lines.element)) continue;
    try {
      writes.set(parentPage, registerSection(text, section));
      // The page being written now keeps the rule of every new file; another entity's page is a registration.
      if (section.parent.entity !== definition.entity) changing.add(parentPage);
    } catch {
      steps.push({
        action: "edit",
        target: parentPage,
        status: "skipped",
        detail: `has no section markers; add by hand: ${lines.importLine} with the imports, and ${lines.related} in the related parts of the RecordSection (or ${lines.element} at the end of a detail that is not one)`,
      });
    }
  }
  return steps;
}

function upgrade(report: Report, options: Map<string, string>, render: OldRenderer): number {
  const folder = resolve(options.get("web") ?? "web");
  const version = checkVersion(required(options, "eolent-version"));
  const packagePath = join(folder, "package.json");
  if (!existsSync(packagePath))
    throw new Error(`there is no web project at ${folder}: write it with eolent-web add first`);
  const recorded = readSettings(folder) ?? {};
  // The old version is read before anything changes: the upgrade is the bump.
  const fromOption = options.get("from");
  const packageText = readFileSync(packagePath, "utf8");
  // Whatever its source (the option, the record, a pin), only a version reaches npm: a pin such as `workspace:*` is refused.
  const fromValue = fromOption ?? recorded.eolentVersion ?? pinnedVersion(packageText);
  if (fromValue === undefined)
    throw new UsageError("the old version is not known (no @eolent/* pin): pass --from");
  if (!isVersion(fromValue))
    throw new UsageError(
      `the old version '${fromValue}' is not a version such as 0.2.0-alpha.4: pass --from`,
    );
  const from = fromValue;
  if (from === version)
    throw new UsageError(
      `the web project is at ${version} already; if you moved the pins by hand, pass --from <the version before the bump>`,
    );
  // The parameters: the options win, then the record; a missing one is named, never asked for.
  const name = options.get("name") ?? recorded.name;
  const auth = options.get("auth") ?? recorded.auth;
  const apiUrl = options.get("api-url") ?? recorded.apiUrl;
  const missing = [
    ...(name === undefined ? ["--name"] : []),
    ...(auth === undefined ? ["--auth"] : []),
    ...(apiUrl === undefined ? ["--api-url"] : []),
  ];
  if (name === undefined || auth === undefined || apiUrl === undefined)
    throw new UsageError(
      `${missing.join(", ")} needed: ${settingsFile} does not hold them (a project made before it)`,
    );
  const settings = { name: checkName(name), auth: checkAuth(auth), apiUrl: checkApiUrl(apiUrl) };
  const before = renderOld(render, from, settings, folder);
  const after = renderNew(settings, version);
  const planned = planUpgrade(
    (path) => (existsSync(join(folder, path)) ? readFileSync(join(folder, path), "utf8") : undefined),
    before,
    after,
    version,
  );
  // The template's screen check would fail the application's tests on every screen it still has to move: until they
  // are moved, the check runs in report mode and the screens are listed here, as a hand step.
  const findings = screenFindings(folder);
  const { plan, reported } = withScreenCheck(
    planned,
    findings,
    after.get("package.json"),
    existsSync(packagePath) ? readFileSync(packagePath, "utf8") : undefined,
  );
  for (const step of plan.steps) {
    // A file already at the new template, or edited where the template did not change, is not news, unless it was
    // written (package.json with its pins moved).
    const quiet = step.status === "current" || step.status === "kept";
    if (quiet && !plan.writes.has(step.path)) continue;
    const status =
      step.status === "left" || step.status === "skipped" ? step.status : report.dryRun ? "planned" : "done";
    report.steps.push({
      action: "edit",
      target: join(folder, step.path),
      status,
      detail: step.detail ?? (quiet ? `the @eolent/* pins moved to ${version}` : step.status),
    });
  }
  if (reported)
    report.steps.push({
      action: "check",
      target: join(folder, "src"),
      status: "left",
      detail:
        "screens to move to the parts of @eolent/ui (the test script runs scripts/check-screens.mjs --report until they are, also in a package.json merged by hand; remove --report after the last one):\n" +
        findings.join("\n"),
    });
  if (!report.dryRun) {
    applyUpgrade(folder, plan);
    writeSettings(folder, { ...settings, eolentVersion: version });
  }
  report.next = [`cd ${folder} && npm install`, `cd ${folder} && npm run typecheck`];
  return reported || plan.steps.some((s) => s.status === "left") ? 3 : 0;
}

export async function main(argv: readonly string[], render: OldRenderer = renderWithNpm): Promise<number> {
  const json = argv.includes("--json");
  let report: Report = {
    command: argv[0] ?? "",
    ok: true,
    dryRun: argv.includes("--dry-run"),
    steps: [],
    error: null,
  };
  let code = 0;
  try {
    const { command, options, flags } = parse(argv);
    if (flags.has("--help") || command === "help") {
      if (!json) process.stdout.write(usage);
    } else if (command === "add") add(report, options);
    else if (command === "sync") await sync(report, options);
    else if (command === "screens") screens(report, options);
    else if (command === "collection-action") collectionAction(report, options);
    else if (command === "soft-delete") code = softDelete(report, options);
    else if (command === "import") code = importButton(report, options);
    else if (command === "upgrade") code = upgrade(report, options, render);
    else throw new UsageError(`unknown command '${command}'`);
  } catch (error) {
    report = { ...report, ok: false, error: error instanceof Error ? error.message : String(error) };
    code = error instanceof UsageError ? 2 : 1;
  }
  if (json) process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  else {
    for (const step of report.steps)
      process.stdout.write(
        `${step.status.padEnd(8)} ${step.action} ${step.target}${step.detail === undefined ? "" : ` (${step.detail})`}\n`,
      );
    if (report.error !== null)
      process.stderr.write(`error: ${report.error}${code === 2 ? "; see eolent-web help" : ""}\n`);
    for (const line of report.next ?? []) process.stdout.write(`next: ${line}\n`);
  }
  return code;
}

// Run as a program (node dist/cli.js, or the eolent-web link npm makes), not when imported.
const invoked = process.argv[1];
if (
  invoked !== undefined &&
  existsSync(invoked) &&
  pathToFileURL(realpathSync(invoked)).href === import.meta.url
) {
  process.exitCode = await main(process.argv.slice(2));
}
