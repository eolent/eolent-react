// `eolent-web import`: the screens of an entity that was given an Excel import after `screens` had written them (the
// backend's `import add`). `screens` never overwrites a file, so without this the list would go on without its button.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { EntityDefinition } from "./definition.ts";
import { merge } from "./merge.ts";
import { Names, screenFiles } from "./screens.ts";

export interface ImportScreenFile {
  readonly path: string;
  /** `skipped`: as it should be. `left`: not changed, `detail` says what to do by hand. */
  readonly status: "write" | "skipped" | "left";
  readonly text?: string;
  readonly detail?: string;
}

const byHand = (names: Names, entity: string): string =>
  `was changed where the button goes: add it by hand (import use${entity}Import from "./${names.file}.import.tsx", call it in the list page and give ListPage its importRows), or move the file aside and run eolent-web screens again`;

/**
 * What becomes of the screens in `module` (the module's folder of the web project) of a definition with `import`. A screen
 * that has the import's file already is left alone, so a person who took the button away does not get it back.
 */
export function importScreens(definition: EntityDefinition, module: string): ImportScreenFile[] {
  if (definition.import !== true)
    throw new Error(
      `the definition of ${definition.entity} does not say import: run the backend's \`import add\` first`,
    );
  const names = new Names(definition);
  const page = join(module, `${names.file}.tsx`);
  if (!existsSync(page)) return [{ path: page, status: "skipped", detail: "there is no such screen" }];
  if (existsSync(join(module, `${names.file}.import.tsx`))) return [{ path: page, status: "skipped" }];
  const before = new Map(screenFiles({ ...definition, import: false }).map((f) => [f.path, f.text]));
  const files: ImportScreenFile[] = [];
  for (const after of screenFiles(definition)) {
    const old = before.get(after.path);
    if (old === after.text) continue;
    const path = join(module, after.path);
    if (old === undefined) {
      // A file of the import itself.
      files.push(
        existsSync(path) ? { path, status: "skipped" } : { path, status: "write", text: after.text },
      );
      continue;
    }
    if (!existsSync(path)) {
      files.push({ path, status: "skipped", detail: "there is no such file" });
      continue;
    }
    const text = readFileSync(path, "utf8");
    if (text === after.text || text.includes(`use${definition.entity}Import`)) {
      files.push({ path, status: "skipped" });
      continue;
    }
    const merged = merge(old, after.text, text);
    files.push(
      merged === undefined
        ? { path, status: "left", detail: byHand(names, definition.entity) }
        : { path, status: "write", text: merged },
    );
  }
  // Without the button the import's own files would only be dead code with a failing test.
  const left = files.filter((f) => f.status === "left");
  return left.some((f) => f.path === page) ? left : files;
}
