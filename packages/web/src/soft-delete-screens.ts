// `eolent-web soft-delete`: the screens of an entity whose delete became soft after `screens` had written them (the
// backend's `entity soft-delete`). `screens` never overwrites a file, so without this the question before a removal would
// go on saying that the record is gone for good, and there would be no Undo and no Deleted view.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { EntityDefinition } from "./definition.ts";
import { merge } from "./merge.ts";
import { Names, screenFiles, softRemoveDetail } from "./screens.ts";
import { sectionFiles, sectionsOf } from "./sections.ts";

export interface SoftDeleteFile {
  readonly path: string;
  /** `skipped`: as it should be. `left`: not changed, `detail` says what to do by hand. */
  readonly status: "write" | "skipped" | "left";
  readonly text?: string;
  readonly detail?: string;
}

/** The texts that said the opposite, or less, of a record that is now kept: the hard delete's, and the soft one of 0.2.0-alpha.18 to alpha.20. */
function earlierDetails(words: string): { readonly en: readonly string[]; readonly cs: readonly string[] } {
  return {
    en: [
      "It is deleted for good and cannot be brought back.",
      `The ${words} is hidden from the lists. A person who may restore it can bring it back.`,
    ],
    cs: [
      "Odstraní se natrvalo a nelze to vrátit.",
      "Záznam zmizí ze seznamů. Kdo ho smí obnovit, může ho vrátit.",
    ],
  };
}

// The removal's question is replaced where it is one of the generator's own texts, however much else of the file was
// edited; a text someone wrote is theirs.
function messagesFile(names: Names, text: string): Omit<SoftDeleteFile, "path"> {
  const key = `"${names.moduleKey}.${names.camel}.remove.detail": `;
  const now = softRemoveDetail(names.words);
  const earlier = earlierDetails(names.words);
  let result = text;
  for (const culture of ["en", "cs"] as const)
    for (const old of earlier[culture])
      result = result.replace(key + JSON.stringify(old), key + JSON.stringify(now[culture]));
  const current = [now.en, now.cs].filter((t) => result.includes(key + JSON.stringify(t))).length;
  const detail =
    current === 2
      ? undefined
      : `${key.slice(0, -2)} has a text of your own in one culture or more: check that it says the record can be restored for a limited time and that Undo is offered`;
  if (result !== text) return { status: "write", text: result, ...(detail === undefined ? {} : { detail }) };
  return detail === undefined ? { status: "skipped" } : { status: "left", detail };
}

/**
 * What becomes of the screens in `module` (the module's folder of the web project) of a definition with `softDelete`;
 * `others` are the module's other definitions, whose sections of this entity are screens of it too.
 */
export function softDeleteScreens(
  definition: EntityDefinition,
  module: string,
  others: readonly EntityDefinition[] = [],
): SoftDeleteFile[] {
  if (definition.softDelete !== true)
    throw new Error(
      `the definition of ${definition.entity} does not say softDelete: run the backend's \`entity soft-delete\` first`,
    );
  const names = new Names(definition);
  const hard = { ...definition, softDelete: false };
  const all = (of: EntityDefinition): { readonly path: string; readonly text: string }[] => [
    ...screenFiles(of),
    ...sectionsOf(of, others)
      .filter((s) => s.child.entity === of.entity)
      .flatMap((s) => sectionFiles(s)),
  ];
  const before = new Map(all(hard).map((f) => [f.path, f.text]));
  const files: SoftDeleteFile[] = [];
  for (const after of all(definition)) {
    const old = before.get(after.path);
    // A picker or a reader of names is the same either way.
    if (old === after.text) continue;
    const path = join(module, after.path);
    if (!existsSync(path)) {
      files.push({ path, status: "skipped", detail: "there is no such screen" });
      continue;
    }
    const text = readFileSync(path, "utf8");
    if (after.path === `${names.file}.messages.ts`) {
      files.push({ path, ...messagesFile(names, text) });
      continue;
    }
    // The soft page and the soft section ask for the permission to restore and offer Undo; the soft test names the permission.
    // That is all this asks: a page or test edited by hand since then keeps its edits, so its text is not compared.
    const restores = text.includes(`${definition.module}.${definition.plural}.Restore`);
    const undone = !after.path.endsWith(".test.tsx") && !text.includes('"shell.deleted.undo"');
    const done = text === after.text || (restores && !undone);
    if (!done && restores) {
      files.push({
        path,
        status: "left",
        detail:
          "asks for the permission to restore but offers no Undo after a removal: add it by hand, or delete the file and run eolent-web screens again",
      });
      continue;
    }
    const merged = done || old === undefined ? undefined : merge(old, after.text, text);
    files.push(
      done
        ? { path, status: "skipped" }
        : merged === undefined
          ? {
              path,
              status: "left",
              detail:
                "was edited where the soft delete changes it (or was written by an earlier version): move it to the soft delete by hand, or delete the file and run eolent-web screens again",
            }
          : { path, status: "write", text: merged },
    );
  }
  return files;
}
