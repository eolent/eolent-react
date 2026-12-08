// The screens of one entity for the web project of an application: a page with the list, the create form and the detail,
// its texts and its tests, as text; and the edits that register them in the module's index.ts and in src/modules/index.ts.
// A port of the generator of the .NET command line (WebEntityGenerator), held to the same output by the golden tests: the
// text templates are screens/*.txt with @Placeholder@ words.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { displayOf } from "./definition.ts";
import type { EntityDefinition, FieldDefinition, ReferenceTargetDefinition } from "./definition.ts";
import { removeComponent, removePanel, removePermission, removeTests } from "./remove.ts";

/** How many fields the list shows as columns. */
const columns = 5;

const wordBoundary = /(?<!^)([A-Z][a-z]|(?<=[a-z0-9])[A-Z])/g;

/** The words of a PascalCase or camelCase name, the first one with a capital (`DueDate` becomes `Due date`). */
export function humanize(name: string): string {
  const words = name.replace(wordBoundary, " $1").trim();
  return words.length === 0 ? name : words.charAt(0).toUpperCase() + words.slice(1).toLowerCase();
}

/** The lower-case, hyphenated form of a PascalCase name (`OrderLine` becomes `order-line`). */
export function kebab(name: string): string {
  return name
    .replace(wordBoundary, "-$1")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

const pascalOf = (wire: string): string => wire.charAt(0).toUpperCase() + wire.slice(1);

/** The label of a field: its words; a reference drops the trailing "id" unless another field would then have the same label. */
export function fieldLabel(field: FieldDefinition, fields: readonly FieldDefinition[]): string {
  const label = humanize(pascalOf(field.name));
  if (field.reference === undefined || !label.endsWith(" id")) {
    return label;
  }
  const shorter = label.slice(0, -3);
  return fields.some((other) => other !== field && humanize(pascalOf(other.name)) === shorter)
    ? label
    : shorter;
}

const escapeRegex = (text: string): string =>
  text.replace(/[\\^$.*+?()[\]{}|#\s-]/g, (c) => (c === " " ? "\\ " : `\\${c}`));

function labelPattern(field: FieldDefinition, fields: readonly FieldDefinition[]): string {
  const label = fieldLabel(field, fields);
  const anchored =
    field.reference !== undefined ||
    fields.some((other) => other !== field && fieldLabel(other, fields).startsWith(label));
  return "^" + escapeRegex(label) + (anchored ? "$" : "");
}

// The generated files import each other with their TypeScript extensions (the web project runs on Vite). The import is
// built from parts so that no import of a .ts file is written literally here, which the package build refuses in dist.
const importLine = (names: string, path: string, kind: "type" | "" = ""): string =>
  "import " + (kind === "type" ? "type " : "") + "{ " + names + " } from " + JSON.stringify(path) + ";";

/** The names the screens of an entity have. */
class Names {
  readonly moduleKey: string;
  readonly moduleFolder: string;
  readonly file: string;
  readonly camel: string;
  readonly route: string;
  readonly words: string;
  readonly pluralWords: string;

  // A plain field, not a parameter property: Node runs this source with type stripping only (the package's bin in the repository).
  readonly definition: EntityDefinition;

  constructor(definition: EntityDefinition) {
    this.definition = definition;
    this.moduleKey = definition.module.toLowerCase();
    this.moduleFolder = kebab(definition.module);
    this.file = kebab(definition.entity);
    this.camel = definition.entity.charAt(0).toLowerCase() + definition.entity.slice(1);
    this.route = kebab(definition.plural);
    this.words = humanize(definition.entity).toLowerCase();
    this.pluralWords = humanize(definition.plural).toLowerCase();
  }
}

interface Target extends ReferenceTargetDefinition {
  readonly pickerFile: string;
  readonly component: string;
}

function targetsOf(definition: EntityDefinition): Map<string, Target> {
  const targets = new Map<string, Target>();
  for (const field of definition.fields) {
    const target = field.reference === undefined ? undefined : definition.references[field.name];
    if (target !== undefined) {
      targets.set(field.name, {
        ...target,
        pickerFile: kebab(target.entity) + "-picker.tsx",
        component: target.entity + "Picker",
      });
    }
  }
  return targets;
}

const distinctTargets = (targets: Map<string, Target>): Target[] => {
  const seen = new Map<string, Target>();
  for (const target of targets.values()) {
    if (!seen.has(target.entity)) seen.set(target.entity, target);
  }
  return [...seen.values()];
};

const byEntity = (a: Target, b: Target): number => (a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : 0);

const templates = new Map<string, string>();
function resource(name: string): string {
  let text = templates.get(name);
  if (text === undefined) {
    text = readFileSync(fileURLToPath(new URL(`../screens/${name}.txt`, import.meta.url)), "utf8").replace(
      /\r\n?/g,
      "\n",
    );
    templates.set(name, text);
  }
  return text;
}

/** The files of the entity, as paths relative to web/src/modules/<module folder>. */
export function screenFiles(
  definition: EntityDefinition,
): { readonly path: string; readonly text: string }[] {
  const names = new Names(definition);
  const targets = targetsOf(definition);
  const files = [
    { path: `${names.file}.tsx`, text: page(names, targets) },
    { path: `${names.file}.messages.ts`, text: messages(names) },
    { path: `${names.file}.test.tsx`, text: test(names, targets) },
  ];
  // One picker per entity that is referenced, shared by every entity of the module that holds its id.
  files.push(...distinctTargets(targets).map((t) => ({ path: t.pickerFile, text: picker(t) })));
  return files;
}

/** The folder of the module under src/modules (`tracker`, `billing-admin`). */
export function moduleFolder(module: string): string {
  return kebab(module);
}

/** The module's index.ts before any entity is registered in it. */
export function moduleIndex(module: string): string {
  const placeholder: EntityDefinition = {
    definitionVersion: 1,
    module,
    entity: "Placeholder",
    plural: "Placeholders",
    apiPath: "placeholders",
    idParam: "placeholderId",
    operationPrefix: "placeholder",
    fields: [],
    create: true,
    update: true,
    delete: false,
    deletePermission: "Delete",
    references: {},
  };
  return fill(resource("module-index.ts"), new Names(placeholder), new Map());
}

/** Registers the entity in the module's index.ts: its import, routes, menu entry, create entry and messages, each at its marker. */
export function registerInModule(text: string, definition: EntityDefinition): string {
  const names = new Names(definition);
  const key = names.moduleKey;
  const { camel, file, route } = names;
  const { module, entity, plural } = definition;
  const routeBase = `${key}.${camel}`;
  text = insertBefore(
    text,
    "// eolent:imports",
    importLine(`${entity}Page`, `./${file}.tsx`),
    importLine(`${camel}Messages`, `./${file}.messages.ts`),
  );
  text = insertBefore(
    text,
    "// eolent:routes",
    `{ id: "${key}.${route}", path: "/${route}", component: ${entity}Page, permission: "${module}.${plural}.Read" },`,
    `{ id: "${key}.${route}.record", path: "/${route}/:id", component: ${entity}Page, permission: "${module}.${plural}.Read" },`,
  );
  text = insertBefore(
    text,
    "// eolent:menu",
    `{ id: "${key}.menu.${route}", label: "${routeBase}.menu", route: "${key}.${route}", permission: "${module}.${plural}.Read" },`,
  );
  if (definition.create) {
    text = insertBefore(
      text,
      "// eolent:create",
      `{ id: "${key}.create.${route}", label: "${routeBase}.new", route: "${key}.${route}", permission: "${module}.${plural}.Create" },`,
    );
  }
  text = insertBefore(text, "// eolent:messages-en", `...${camel}Messages.en,`);
  return insertBefore(text, "// eolent:messages-cs", `...${camel}Messages.cs,`);
}

/** Registers the module in src/modules/index.ts: its import, the route and menu registration and its messages. */
export function registerModule(text: string, module: string): string {
  const key = module.toLowerCase();
  text = insertBefore(
    text,
    "// eolent:imports",
    importLine(`${key}Messages, ${key}Module`, `./${kebab(module)}/index.ts`),
  );
  return insertBefore(
    text,
    "// eolent:register",
    `registry.register(${key}Module());`,
    `catalog.register("${key}", ${key}Messages);`,
  );
}

/** Inserts lines before the line that holds the marker, with that line's indentation, unless the first of them is there already. */
function insertBefore(text: string, marker: string, ...lines: string[]): string {
  if (text.includes(lines[0] ?? "")) {
    return text;
  }
  const at = text.indexOf(marker);
  if (at < 0) {
    throw new Error(
      `the marker "${marker}" is not there: this file was not made from the Eolent web template (or the line was removed); add the registration by hand`,
    );
  }
  const lineStart = text.lastIndexOf("\n", at) + 1;
  const indent = text.slice(lineStart, at);
  return text.slice(0, lineStart) + lines.map((l) => indent + l + "\n").join("") + text.slice(lineStart);
}

function converter(field: FieldDefinition): string {
  switch (field.type) {
    case "int":
    case "long":
      return "asInteger";
    case "decimal":
      return "asNumber";
    case "bool":
      return "asBoolean";
    case "datetime":
      return "asDateTime";
    default:
      return "asText";
  }
}

const lengthOf = (field: FieldDefinition): number => field.length ?? 100;

function spec(field: FieldDefinition, key: string): string {
  let type: string | undefined;
  switch (field.type) {
    case "string":
      type = lengthOf(field) > 200 ? "textarea" : field.name.toLowerCase() === "email" ? "email" : undefined;
      break;
    case "int":
    case "long":
      type = "integer";
      break;
    case "decimal":
      type = "decimal";
      break;
    case "bool":
      type = "checkbox";
      break;
    case "date":
      type = "date";
      break;
    case "datetime":
      type = "datetime";
      break;
    default:
      type = undefined;
  }
  const required = field.required && field.type !== "bool" ? ", required: true" : "";
  const maxLength =
    field.type === "string" && lengthOf(field) > 0 ? `, maxLength: ${String(lengthOf(field))}` : "";
  const format = field.type === "guid" ? ', format: "guid"' : "";
  return `{ name: "${field.name}", label: t("${key}.field.${field.name}")${type === undefined ? "" : `, type: "${type}"`}${required}${maxLength}${format} },`;
}

function cell(names: Names, field: FieldDefinition, isDisplay: boolean, key: string): string {
  const value = `${names.camel}.${field.name}`;
  if (isDisplay) {
    const id = names.camel + ".id";
    return [
      "              <TableCell>",
      "                <RecordLink",
      `                  base="/${names.route}"`,
      `                  id={${id}}`,
      '                  variant="ghost"',
      '                  size="sm"',
      "                  onSelect={() => {",
      `                    setSelected(${id});`,
      "                  }}",
      "                >",
      `                  {textOf(${value})}`,
      "                </RecordLink>",
      "              </TableCell>",
    ].join("\n");
  }
  return field.type === "bool"
    ? `              <TableCell>{${value} === null ? "" : t(${value} ? "${key}.yes" : "${key}.no")}</TableCell>`
    : `              <TableCell>{textOf(${value})}</TableCell>`;
}

function page(names: Names, targets: Map<string, Target>): string {
  const e = names.definition;
  const fields = e.fields;
  const display = displayOf(e);
  const used = new Set<string>(["textOf", "valuesOfRecord"]);
  if (e.create) used.add("createBodyOf");
  if (e.update) used.add("patchBodyOf");
  if (e.create || e.update) {
    for (const field of fields) used.add(converter(field));
  }
  const key = `${names.moduleKey}.${names.camel}`;
  const shown = [...fields.filter((f) => f === display), ...fields.filter((f) => f !== display)].slice(
    0,
    columns,
  );
  const heads = shown
    .map((f) => `            <TableHead>{t("${key}.field.${f.name}")}</TableHead>`)
    .join("\n");
  const cells = shown.map((f) => cell(names, f, f === display, key)).join("\n");
  const tokens = new Map<string, string>([
    ["@@IMPORTS@@", imports(e, [...used].sort(ordinal), targets)],
    [
      "@@REFERENCE_FIELDS@@",
      targets.size === 0
        ? ""
        : "/** The fields that hold the id of another record: each has a picker of that record, not a text box. */\nconst referenceFields: ReadonlySet<string> = new Set([" +
          fields
            .filter((f) => targets.has(f.name))
            .map((f) => `"${f.name}"`)
            .join(", ") +
          "]);\n",
    ],
    [
      "@@PLAIN_SPECS@@",
      targets.size === 0 ? "specs" : "specs.filter((spec) => !referenceFields.has(spec.name))",
    ],
    ["@@NEW_PICKERS@@", pickers(names, targets, "new")],
    ["@@FORM_PICKERS@@", pickers(names, targets, "form")],
    ["@@VIEW_PICKERS@@", pickers(names, targets, "view")],
    ["@@VIEW_T@@", targets.size === 0 ? "" : "  const t = useT();"],
    ["@@VIEW_OPEN@@", targets.size === 0 ? "" : "    <>"],
    ["@@VIEW_CLOSE@@", targets.size === 0 ? "" : "    </>"],
    ["@@A_FORM@@", e.create ? "a form to create one, " : ""],
    ["@@THE_FORM@@", e.create ? "the form of a new one, " : ""],
    ["@@CONVERTERS@@", fields.map((f) => `  ${f.name}: ${converter(f)},`).join("\n")],
    [
      "@@KINDS@@",
      fields.map((f) => `  ${f.name}: "${f.type === "datetime" ? "datetime" : "text"}",`).join("\n"),
    ],
    ["@@SPECS@@", fields.map((f) => "    " + spec(f, key)).join("\n")],
    ["@@HEADS@@", heads],
    ["@@CELLS@@", cells],
    [
      "@@DEFAULTS@@",
      fields.some((f) => f.type === "bool")
        ? " " +
          fields
            .filter((f) => f.type === "bool")
            .map((f) => `${f.name}: "false"`)
            .join(", ") +
          " "
        : "",
    ],
    ["@@REMOVE_PERMISSION@@", removePermission],
    ["@@REMOVE_PANEL@@", removePanel],
    ["@@REMOVE_COMPONENT@@", removeComponent],
  ]);
  return fill(resource("page.tsx"), names, tokens);
}

const ordinal = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function imports(e: EntityDefinition, used: string[], targets: Map<string, Target>): string {
  const edit = e.create || e.update;
  const lines: string[] = [];
  if (edit) lines.push('import { useState } from "react";');
  lines.push('import type { ReactNode } from "react";');
  if (e.update || e.delete) lines.push('import { ifMatch } from "@eolent/api-client";');
  const core: string[] = [];
  if (edit || e.delete) core.push("Allowed");
  if (e.update) core.push("usePermission");
  if (core.length > 0) lines.push(`import { ${core.join(", ")} } from "@eolent/core/react";`);
  const shell = ["ProblemAlert", "RecordLink"];
  if (e.delete) shell.push("useAsk");
  if (e.create) shell.push("useCreateRequest");
  shell.push("useSelectedRecord", "useT");
  if (e.update) shell.push("useUnsavedChanges");
  lines.push(`import { ${shell.join(", ")} } from "@eolent/shell";`);
  const forms = ["Fields"];
  if (e.create) forms.push("FormActions");
  if (e.update || e.delete) forms.push("StaleNotice");
  lines.push(`import { ${forms.join(", ")} } from "@eolent/shell/forms";`);
  if (edit) lines.push('import { useValidation } from "@eolent/shell/forms";');
  lines.push(
    edit
      ? 'import type { FieldSpec, Values } from "@eolent/shell/forms";'
      : 'import type { FieldSpec } from "@eolent/shell/forms";',
  );
  lines.push(
    edit || e.delete
      ? 'import { useChange, useList, useResource } from "@eolent/shell/data";'
      : 'import { useList, useResource } from "@eolent/shell/data";',
  );
  const ui = ["Button"];
  if (e.create) ui.push("Dialog");
  ui.push(
    "EmptyState",
    "LoadMore",
    "Page",
    "Section",
    "Spinner",
    ...(e.create || e.update || e.delete ? ["Stack"] : []),
    "Table",
    "TableBody",
    "TableCell",
    "TableHead",
    "TableHeader",
    "TableRow",
  );
  lines.push("import {\n" + ui.map((n) => `  ${n},`).join("\n") + '\n} from "@eolent/ui";');
  lines.push(importLine("useAppClient", "../../client-context.tsx"));
  lines.push(importLine("operations", "../../generated/schema.d.ts", "type"));
  lines.push(importLine(used.join(", "), "../fields.ts"));
  lines.push(
    ...distinctTargets(targets)
      .sort(byEntity)
      .map((t) => importLine(t.component, `./${t.pickerFile}`)),
  );
  if (edit) lines.push(importLine("Converter", "../fields.ts", "type"));
  return lines.join("\n");
}

function pickers(names: Names, targets: Map<string, Target>, mode: "new" | "form" | "view"): string {
  const key = `${names.moduleKey}.${names.camel}`;
  // The forms hold their fields in a Stack, a level deeper than the view's fragment.
  const indent = mode === "view" ? "      " : "        ";
  const lines: string[] = [];
  for (const field of names.definition.fields) {
    const target = targets.get(field.name);
    if (target === undefined) continue;
    const wire = field.name;
    const prefix = mode === "new" ? "new-" + names.camel : names.camel;
    lines.push(`${indent}<${target.component}`);
    lines.push(`${indent}  id="${prefix}-${wire}"`);
    lines.push(`${indent}  label={t("${key}.field.${wire}")}`);
    lines.push(`${indent}  searchLabel={t("${key}.find.${wire}")}`);
    lines.push(`${indent}  moreLabel={t("${key}.pickMore")}`);
    if (!field.required) lines.push(`${indent}  emptyLabel={t("${key}.pickNone")}`);
    if (mode === "view") {
      lines.push(`${indent}  value={valuesOfRecord(props.${names.camel}, kinds).${wire} ?? ""}`);
      lines.push(`${indent}  disabled`);
      lines.push(`${indent}  onChange={() => undefined}`);
    } else {
      const set = mode === "new" ? "setValues" : "setEdits";
      lines.push(`${indent}  value={values.${wire} ?? ""}`);
      lines.push(`${indent}  error={change.fields.${wire} ?? validation.errors.${wire}}`);
      lines.push(`${indent}  disabled={${mode === "new" ? "change.pending" : "change.pending || !allowed"}}`);
      lines.push(`${indent}  onChange={(id) => {`);
      lines.push(`${indent}    ${set}((previous) => ({ ...previous, ${wire}: id }));`);
      lines.push(`${indent}    validation.edit("${wire}", { ...values, ${wire}: id });`);
      lines.push(`${indent}  }}`);
    }
    lines.push(`${indent}/>`);
  }
  return lines.join("\n");
}

function picker(target: Target): string {
  return `// The picker of a ${humanize(target.entity).toLowerCase()} for the forms of this module that hold its id. Generated by \`eolent entity add --ui\`; it is ordinary code, so edit it.
import { useCallback } from "react";
import type { ReactNode } from "react";
import { EntityPicker } from "@eolent/shell/forms";
${importLine("useAppClient", "../../client-context.tsx")}
${importLine("textOf", "../fields.ts")}

/** How many matches the picker asks for: a full page says that more match, and typing more of the name narrows them. */
const matches = 25;

export function ${target.component}(props: {
  readonly id: string;
  readonly label: string;
  /** The hint inside the empty box. */
  readonly searchLabel: string;
  /** Said under the box while the matches are only the first ones. */
  readonly moreLabel: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
  /** The text of the choice that means "none" (an empty value), or undefined when a choice is required. */
  readonly emptyLabel?: string | undefined;
  readonly error?: string | undefined;
}): ReactNode {
  const client = useAppClient();
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {
      const page = await client.get("/api/v1/${target.apiPath}", { query: { limit: matches, ...(query === "" ? {} : { q: query }) }, signal });
      return {
        options: page.items.map((record) => ({ id: record.id, name: textOf(record.${target.display}) })),
        more: page.items.length >= matches,
      };
    },
    [client],
  );
  const read = useCallback(
    async (id: string, signal: AbortSignal) => {
      const record = await client.get("/api/v1/${target.apiPath}/{${target.idParam}}", { path: { ${target.idParam}: id }, signal });
      return { id: record.id, name: textOf(record.${target.display}) };
    },
    [client],
  );
  return (
    <EntityPicker
      id={props.id}
      label={props.label}
      searchLabel={props.searchLabel}
      moreLabel={props.moreLabel}
      value={props.value}
      onChange={props.onChange}
      search={search}
      read={read}
      disabled={props.disabled === true}
      emptyLabel={props.emptyLabel}
      error={props.error}
    />
  );
}
`;
}

const jsonString = (text: string): string => '"' + text.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';

function messages(names: Names): string {
  const e = names.definition;
  const key = `${names.moduleKey}.${names.camel}`;
  const title = humanize(e.plural);
  const en: [string, string][] = [
    [`${key}.title`, title],
    [`${key}.menu`, title],
    [`${key}.none`, `There are no ${names.pluralWords} yet.`],
  ];
  if (e.create) en.splice(2, 0, [`${key}.new`, "New " + names.words]);
  en.push(...e.fields.map((f): [string, string] => [`${key}.field.${f.name}`, fieldLabel(f, e.fields)]));
  const references = e.fields.filter((f) => f.reference !== undefined);
  for (const reference of references) {
    const words = humanize(reference.reference ?? "").toLowerCase();
    en.push([
      `${key}.find.${reference.name}`,
      `Find ${"aeiou".includes(words.charAt(0)) ? "an" : "a"} ${words}`,
    ]);
  }
  if (references.length > 0)
    en.push([`${key}.pickMore`, "Only the first matches are shown: type more to narrow the list."]);
  if (references.some((f) => !f.required)) en.push([`${key}.pickNone`, "None"]);
  en.push(
    [`${key}.cancel`, "Cancel"],
    [`${key}.close`, "Close"],
    [`${key}.more`, "Load more"],
    [`${key}.yes`, "Yes"],
    [`${key}.no`, "No"],
    [`${key}.stale.title`, `This ${names.words} changed meanwhile`],
    [
      `${key}.stale.detail`,
      "Someone saved a newer version. Load it to see what changed; what you typed stays in the form.",
    ],
    [`${key}.stale.reload`, "Load the current version"],
  );
  const cancelAt = (): number => en.findIndex(([k]) => k === `${key}.cancel`);
  if (e.create) en.splice(cancelAt(), 0, [`${key}.create`, "Create"]);
  if (e.update) en.splice(cancelAt(), 0, [`${key}.save`, "Save"]);
  if (e.delete) {
    en.push(
      [`${key}.remove`, "Remove"],
      [`${key}.remove.title`, `Remove this ${names.words}?`],
      [`${key}.remove.detail`, "It is deleted for good and cannot be brought back."],
      [`${key}.remove.confirm`, "Remove " + names.words],
      [`${key}.removed`, "Removed"],
    );
  }
  const cs: [string, string][] = [
    [`${key}.title`, title],
    [`${key}.menu`, title],
  ];
  cs.push(...e.fields.map((f): [string, string] => [`${key}.field.${f.name}`, fieldLabel(f, e.fields)]));
  const domainWords = cs.length;
  cs.push([`${key}.none`, "Zatím tu nic není."]);
  cs.push(...references.map((f): [string, string] => [`${key}.find.${f.name}`, "Najít záznam"]));
  if (references.length > 0)
    cs.push([`${key}.pickMore`, "Zobrazí se jen první shody: pište dál a seznam se zúží."]);
  if (references.some((f) => !f.required)) cs.push([`${key}.pickNone`, "Žádný"]);
  if (e.create) cs.push([`${key}.new`, "Nový záznam"], [`${key}.create`, "Vytvořit"]);
  if (e.update) cs.push([`${key}.save`, "Uložit"]);
  cs.push(
    [`${key}.cancel`, "Zrušit"],
    [`${key}.close`, "Zavřít"],
    [`${key}.more`, "Načíst další"],
    [`${key}.yes`, "Ano"],
    [`${key}.no`, "Ne"],
    [`${key}.stale.title`, "Záznam se mezitím změnil"],
    [
      `${key}.stale.detail`,
      "Někdo uložil novější verzi. Načtěte ji, abyste viděli, co se změnilo; to, co jste napsali, ve formuláři zůstane.",
    ],
    [`${key}.stale.reload`, "Načíst aktuální verzi"],
  );
  if (e.delete) {
    cs.push(
      [`${key}.remove`, "Odstranit"],
      [`${key}.remove.title`, "Odstranit tento záznam?"],
      [`${key}.remove.detail`, "Odstraní se natrvalo a nelze to vrátit."],
      [`${key}.remove.confirm`, "Odstranit záznam"],
      [`${key}.removed`, "Odstraněno"],
    );
  }
  const block = (items: [string, string][]): string =>
    items.map(([k, text]) => `    "${k}": ${jsonString(text)},`).join("\n");
  return `// The texts of the ${e.entity} screens, by culture. Every key starts with the module's name (\`${names.moduleKey}.\`). The backend's own localization resources are applied over these; add a culture by adding a block.
export const ${names.camel}Messages = {
  en: {
${block(en)}
  },
  cs: {
    // The names of this entity and its fields (the first ${String(domainWords)} entries) are still the English words: translate them. The rest is Czech already.
${block(cs)}
  },
} as const;
`;
}

/** The id of the sample record every picker's fake answers with. */
const targetId = "11111111-1111-4111-8111-111111111111";
const targetName = (target: Target): string => `Sample ${target.display}`;

function pickerAnswers(targets: Map<string, Target>): string {
  if (targets.size === 0) return "";
  const lines = [
    "",
    "/** The answers of the pickers of this page: what they search and read by id. */",
    "const pickerAnswers = {",
  ];
  for (const target of distinctTargets(targets).sort(byEntity)) {
    const record = `{ id: "${targetId}", ${target.display}: "${targetName(target)}" }`;
    lines.push(`  "GET /api/v1/${target.apiPath}": list([${record}]),`);
    lines.push(`  "GET /api/v1/${target.apiPath}/{${target.idParam}}": () => (${record}),`);
  }
  lines.push("};");
  lines.push(
    "const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });",
  );
  return lines.join("\n");
}

function typedSample(field: FieldDefinition): string {
  switch (field.type) {
    case "int":
    case "long":
      return "4";
    case "decimal":
      return "12.5";
    case "date":
      return "2026-01-31";
    case "datetime":
      return "2026-01-31T12:00";
    case "guid":
      return targetId;
    default:
      if (field.name.toLowerCase() === "email")
        return lengthOf(field) >= 18 ? "sample@example.com" : "a@b.co";
      return "x".repeat(Math.min(6, Math.max(1, lengthOf(field))));
  }
}

function jsonSample(field: FieldDefinition): string {
  switch (field.type) {
    case "string":
      return `"Sample ${field.name}"`;
    case "int":
    case "long":
      return "3";
    case "decimal":
      return "12.5";
    case "bool":
      return "false";
    case "date":
      return '"2026-01-31"';
    case "datetime":
      return '"2026-01-31T12:00:00Z"';
    default:
      return `"${targetId}"`;
  }
}

function test(names: Names, targets: Map<string, Target>): string {
  const e = names.definition;
  const display = displayOf(e);
  const record = [
    '  id: "r1",',
    ...e.fields.map((f) => `  ${f.name}: ${jsonSample(f)},`),
    '  version: "v1",',
    '  createdAt: "2026-11-26T10:00:00Z",',
    '  updatedAt: "2026-11-26T10:00:00Z",',
  ];
  const number = e.fields.find((f) => f.type === "int" || f.type === "long");
  const filled = e.fields.filter((f) => f !== display && ((f.required && f.type !== "bool") || f === number));
  let fillStep = "";
  for (const f of filled) {
    const target = targets.get(f.name);
    if (target !== undefined) {
      fillStep += `    fireEvent.change(await screen.findByLabelText(/${labelPattern(f, e.fields)}/), { target: { value: "Sample" } });\n`;
      fillStep += `    fireEvent.click(await screen.findByRole("option", { name: "${targetName(target)}" }));\n`;
    } else {
      fillStep += `    fireEvent.change(await screen.findByLabelText(/${labelPattern(f, e.fields)}/), { target: { value: "${typedSample(f)}" } });\n`;
    }
  }
  const requiredField = e.fields.find((f) => f.required && f.type !== "bool");
  const clientStep =
    requiredField === undefined
      ? ""
      : [
          '  it("sends nothing while a required field is empty, and says so under the field", async () => {',
          '    const { client, calls } = fakeClient({ "GET /api/v1/@plural@": list([]) });',
          "    page(client, readAndCreate);",
          '    fireEvent.click((await screen.findAllByRole("button", { name: "New @entityword@" }))[0] as HTMLElement);',
          '    fireEvent.click(screen.getByRole("button", { name: "Create" }));',
          '    expect((await screen.findAllByText("This field is required.")).length).toBeGreaterThan(0);',
          "    expect(screen.getByLabelText(/" +
            labelPattern(requiredField, e.fields) +
            '/).getAttribute("aria-invalid")).toBe("true");',
          '    expect(calls.filter((c) => c.method === "POST")).toHaveLength(0);',
          "  });",
          "",
          "",
        ].join("\n");
  const permissions = ["Read", e.create ? "Create" : undefined, e.update ? "Update" : undefined].filter(
    (p) => p !== undefined,
  );
  const tokens = new Map<string, string>([
    ["@@SAMPLE_RECORD@@", record.join("\n")],
    ["@@CLIENT_STEP@@", clientStep],
    [
      "@@FILL_STEP@@",
      fillStep +
        `    fireEvent.change(screen.getByLabelText(/${labelPattern(display, e.fields)}/), { target: { value: "First" } });\n`,
    ],
    [
      "@@NUMBER_ASSERT@@",
      (number === undefined ? "" : `    expect(first.body.${number.name}).toBe(4);\n`) +
        filled
          .filter((f) => targets.has(f.name))
          .map((f) => `    expect(first.body.${f.name}).toBe("${targetId}");\n`)
          .join(""),
    ],
    ["@@FAKE_CLIENT_IMPORT@@", targets.size === 0 ? "fakeClient" : "fakeClient as fakeClientOf"],
    ["@@PICKER_ANSWERS@@", pickerAnswers(targets)],
    ["@@REMOVE_TESTS@@", removeTests],
    [
      "@@TEST_IMPORT@@",
      e.create || e.update || e.delete
        ? 'import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";'
        : 'import { cleanup, render, screen } from "@testing-library/react";',
    ],
    ["@@PERMISSIONS@@", "[" + permissions.map((p) => `"@Module@.@Plural@.${p}"`).join(", ") + "]"],
  ]);
  return fill(resource("test.tsx"), names, tokens);
}

/** The tokens of the reference pickers: the only ones whose line goes away when they are empty. */
const lineTokens = new Set([
  "@@REFERENCE_FIELDS@@",
  "@@NEW_PICKERS@@",
  "@@FORM_PICKERS@@",
  "@@VIEW_PICKERS@@",
  "@@VIEW_T@@",
  "@@VIEW_OPEN@@",
  "@@VIEW_CLOSE@@",
  "@@PICKER_ANSWERS@@",
]);

const keeps = (block: string, e: EntityDefinition): boolean =>
  block === "Create"
    ? e.create
    : block === "Update"
      ? e.update
      : block === "Edit"
        ? e.create || e.update
        : !e.update;

function fill(template: string, names: Names, tokens: Map<string, string>): string {
  const e = names.definition;
  // A block between @CreateBegin@ and @CreateEnd@ (and Update, Edit, NoUpdate) stays only for an entity that has that operation.
  let text = template.replace(
    /^@(Create|Update|Edit|NoUpdate)Begin@\n([\s\S]*?)^@\1End@\n/gm,
    (_, block: string, body: string) => (keeps(block, e) ? body : ""),
  );
  text = text.replace(/^[ \t]*@@(REMOVE_\w+)@@\n/gm, (_, name: string) => {
    const snippet = tokens.get(`@@${name}@@`);
    return e.delete && snippet !== undefined ? snippet + "\n" : "";
  });
  for (const [token, value] of tokens) {
    if (value.length === 0 && lineTokens.has(token)) {
      text = text.replace(
        new RegExp("^[ \\t]*" + token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\n", "gm"),
        "",
      );
    }
    text = text.split(token).join(value);
  }
  const display = e.fields.length > 0 ? displayOf(e) : undefined;
  const aEntity =
    (names.words.length > 0 && "aeiou".includes(names.words.charAt(0)) ? "an " : "a ") + names.words;
  const replacements: [string, string][] = [
    // The operation ids are the backend's (operationPrefix): .NET writes trackerWorkItems, Kotlin timeTrackingWorkItems for a module TimeTracking.
    ["@operationPrefix@", e.operationPrefix],
    ["@Entity@", e.entity],
    ["@entityword@", names.words],
    ["@aentity@", aEntity],
    ["@entitykey@", names.camel],
    ["@entity@", names.camel],
    ["@DeletePermission@", e.deletePermission],
    ["@Plural@", e.plural],
    ["@pluralwords@", names.pluralWords],
    ["@plural@", e.apiPath],
    ["@route@", names.route],
    ["@modulekey@", names.moduleKey],
    ["@Module@", e.module],
    ["@idParam@", e.idParam],
    ["@file@", names.file],
    ["@DisplayPattern@", display === undefined ? "" : labelPattern(display, e.fields)],
    ["@DisplayLabel@", display === undefined ? "" : fieldLabel(display, e.fields)],
    ["@DisplayValue@", display === undefined ? "" : `Sample ${display.name}`],
    ["@display@", display?.name ?? ""],
  ];
  for (const [from, to] of replacements) text = text.split(from).join(to);
  return text;
}
