// The web project of an application, written from template/ (the same files `dotnet new eolent-web` writes): its names and
// versions filled in, and the blocks of the other sign-in left out. The template's conditional lines are the ones of
// `dotnet new`: `#if (AuthOwn)` (or `//#if`, `<!--#if ... -->`), `#else`, `#endif`, each a whole line that is removed.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

export interface WebOptions {
  /** The application's name (`Tickets`): the page title and the README. */
  readonly name: string;
  /** The version of the @eolent packages the project uses (the backend's Eolent version). */
  readonly eolentVersion: string;
  /** Where the development server finds the host (the proxy target of /api and /openapi). */
  readonly apiUrl: string;
  /** How people sign in: at an identity provider, with a password form against a host that issues its own tokens, or at a proxy in front of the application that adds the token. */
  readonly auth: "oidc" | "own" | "proxy";
}

const templateRoot = fileURLToPath(new URL("../template", import.meta.url));

const directive = /^\s*(?:#|\/\/#|<!--#)(if|elseif|else|endif)\b\s*(?:\((!?)(\w+)\))?\s*(?:-->)?\s*$/;

/** Keeps the lines of the blocks whose condition holds; the directive lines themselves go. Conditions are `Flag` or `!Flag`. */
export function conditional(text: string, flags: ReadonlySet<string>): string {
  const out: string[] = [];
  // Each open block: whether its current branch is kept, and whether an earlier branch already was.
  const stack: { keep: boolean; taken: boolean; outer: boolean }[] = [];
  const active = (): boolean => stack.every((s) => s.keep);
  for (const line of text.split("\n")) {
    const match = directive.exec(line);
    if (match === null) {
      if (active()) out.push(line);
      continue;
    }
    const [, kind, not, flag] = match;
    const holds = flag !== undefined && flags.has(flag) !== (not === "!");
    if (kind === "if") {
      stack.push({ keep: holds, taken: holds, outer: active() });
    } else {
      const top = stack.at(-1);
      if (top === undefined) throw new Error(`#${String(kind)} without #if`);
      if (kind === "endif") stack.pop();
      else if (kind === "else") top.keep = !top.taken;
      else {
        top.keep = !top.taken && holds;
        top.taken = top.taken || holds;
      }
    }
  }
  if (stack.length > 0) throw new Error("#if without #endif");
  return out.join("\n");
}

const walk = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

/** The files of the web project, by path relative to its folder. */
export function webFiles(options: WebOptions): Map<string, string> {
  const own = options.auth === "own";
  const skippedWithoutOwn = new Set(["src/session.ts", "src/session.test.ts", "src/sign-in-messages.ts"]);
  // AuthOwn, AuthProxy or AuthOidc: the one sign-in of the project (a block of `!AuthOwn` is shared by the two that have the identity module).
  const flags = new Set([own ? "AuthOwn" : options.auth === "proxy" ? "AuthProxy" : "AuthOidc"]);
  const files = new Map<string, string>();
  for (const file of walk(templateRoot)) {
    // npm leaves a file named .gitignore out of a published package, so the template keeps it as _gitignore.
    const path = relative(templateRoot, file)
      .split("\\")
      .join("/")
      .replace(/(^|\/)_gitignore$/, "$1.gitignore");
    if (!own && skippedWithoutOwn.has(path)) continue;
    const text = conditional(readFileSync(file, "utf8"), flags)
      .split("AppPrefix")
      .join(options.name)
      .split("eolent-app-slug")
      .join(options.name.toLowerCase())
      .split("EOLENT_VERSION")
      .join(options.eolentVersion)
      .split("API_URL_PLACEHOLDER")
      .join(options.apiUrl);
    files.set(path, text);
  }
  return files;
}

export const foreignFolder = (folder: string): string =>
  `${folder} exists, is not empty and is not a web project of Eolent; move it away or choose another folder`;

/** What is at [folder]: a web project already, nothing (or an empty folder), or files of something else. */
export function webFolderState(folder: string): "exists" | "empty" | "foreign" {
  if (existsSync(join(folder, "package.json"))) return "exists";
  return existsSync(folder) && readdirSync(folder).length > 0 ? "foreign" : "empty";
}

/** Writes the web project into [folder]: refused when the folder has files of its own; skipped when it is a web project already. */
export function addWeb(folder: string, options: WebOptions): "written" | "exists" {
  const state = webFolderState(folder);
  if (state === "exists") return "exists";
  if (state === "foreign") {
    throw new Error(foreignFolder(folder));
  }
  for (const [path, text] of webFiles(options)) {
    const target = join(folder, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return "written";
}
