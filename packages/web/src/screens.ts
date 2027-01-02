// The screens of one entity for the web project of an application: a page with the list, the create form and the detail,
// its texts and its tests, as text; and the edits that register them in the module's index.ts and in src/modules/index.ts.
// A port of the generator of the .NET command line (WebEntityGenerator), held to the same output by the golden tests: the
// text templates are screens/*.txt with @Placeholder@ words.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { displayOf, listed, listQuery } from "./definition.ts";
import { importColumn } from "./import.ts";
import type { EntityDefinition, FieldDefinition, ReferenceTargetDefinition } from "./definition.ts";
import { removePermission, removeTests, softTestImports, softTests } from "./remove.ts";
import {
  ownDepartmentId,
  ownerFieldOf,
  ownerLabels,
  ownerParts,
  ownerTests,
  ownerUserId,
  ownersFile,
  withoutOwnerColumn,
} from "./owner.ts";
import type { OwnerParts } from "./owner.ts";
import {
  applyLines,
  lineMessages,
  lineNames,
  lineSample,
  lineShellImports,
  lineTargetsOf,
  lineTests,
} from "./lines.ts";
import { applyHistory, historyPart, historyTests } from "./history.ts";

/** The line above which the imports of the children sections go in a page of version 2. */
export const sectionImportsMarker =
  "// eolent:section-imports (the imports of the sections of the entities that refer to this one go above this line)";
/** The line above which the children sections go among the related parts of the record in a page of version 2. */
export const relatedMarker =
  "// eolent:related (the sections of the entities that refer to this one go above this line)";
/** The same line in a page written before the detail was a `RecordSection`: such a page still gets its sections there. */
export const sectionsMarker =
  "{/* eolent:sections (the sections of the entities that refer to this one go above this line) */}";

/** How many fields the list shows as columns. */
const columns = 5;

/** The message with the word for one record of an entity whose records are named by a short id. */
const oneKeyOf = (module: string, entity: string): string =>
  `${module.toLowerCase()}.${entity.charAt(0).toLowerCase()}${entity.slice(1)}.one`;

/**
 * The code of the name of a record (`record` is the variable that holds it): its `display` property, or for `id` the
 * entity's word and the last eight characters of the id, a short id (the code then needs `t` in scope).
 */
export const nameCode = (module: string, entity: string, display: string, record: string): string =>
  display === "id"
    ? `\`\${t("${oneKeyOf(module, entity)}")} \${${record}.id.slice(-8)}\``
    : `textOf(${record}.${display})`;

/** A name by a short id, as the generated tests expect it. */
export const shortSample = (entity: string, id: string): string => `${humanize(entity)} ${id.slice(-8)}`;

/** Takes textOf out of the import of a file that names everything by a short id and reads no other text. */
export function withoutUnusedTextOf(text: string): string {
  if (text.includes("textOf(")) return text;
  return text.replace(/^import \{([^}]*)\} from "\.\.\/fields\.ts";\n/m, (_, names: string) => {
    const kept = names
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name !== "textOf");
    return kept.length === 0 ? "" : importLine(kept.join(", "), "../fields.ts") + "\n";
  });
}

/** The fields the list shows: the display first, then those `columns` names, in its order; without it the others in order, as many as there are columns. Long text is no column. */
export const shownOf = (e: EntityDefinition): FieldDefinition[] => {
  const display = displayOf(e);
  const others = e.fields.filter((f) => f.name !== display.name && listed(f));
  return e.columns === undefined
    ? [display, ...others].slice(0, columns)
    : [display, ...e.columns.flatMap((name) => others.filter((f) => f.name === name))];
};

/** Whether the list has a _Created_ column: the records carry `createdAt` and `columns`, where the definition says them, names it. */
const listsCreated = (e: EntityDefinition): boolean =>
  hasCreated(e) && (e.columns?.includes("createdAt") ?? true);

/** Version 2: the targets whose names the list shows (a reference among the shown fields), one per entity. */
const namedTargetsOf = (targets: Map<string, Target>, shown: readonly FieldDefinition[]): Target[] =>
  distinctTargets(
    new Map(
      [...targets].filter(([field, t]) => t.plural !== undefined && shown.some((f) => f.name === field)),
    ),
  ).sort(byEntity);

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

export function labelPattern(field: FieldDefinition, fields: readonly FieldDefinition[]): string {
  const label = fieldLabel(field, fields);
  const anchored =
    field.reference !== undefined ||
    fields.some((other) => other !== field && fieldLabel(other, fields).startsWith(label));
  return "^" + escapeRegex(label) + (anchored ? "$" : "");
}

// The generated files import each other with their TypeScript extensions (the web project runs on Vite). The import is
// built from parts so that no import of a .ts file is written literally here, which the package build refuses in dist.
export const importLine = (names: string, path: string, kind: "type" | "" = ""): string =>
  "import " + (kind === "type" ? "type " : "") + "{ " + names + " } from " + JSON.stringify(path) + ";";

/** The names the screens of an entity have. */
export class Names {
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
    this.definition = withoutOwnerColumn(definition);
    this.moduleKey = definition.module.toLowerCase();
    this.moduleFolder = kebab(definition.module);
    this.file = kebab(definition.entity);
    this.camel = definition.entity.charAt(0).toLowerCase() + definition.entity.slice(1);
    this.route = kebab(definition.plural);
    this.words = humanize(definition.entity).toLowerCase();
    this.pluralWords = humanize(definition.plural).toLowerCase();
  }
}

export interface Target extends ReferenceTargetDefinition {
  /** The permission that lets a person read it. */
  readonly permission: string;
  /** Whether a name of one of its records links to a page of that record. */
  readonly linked: boolean;
  readonly pickerFile: string;
  readonly component: string;
  /** Version 2: the hook that reads the names of its records for a list (`useTicketNames`), in the picker's file. */
  readonly namesHook: string;
  /** Version 2, a lookup: the hook that reads all its rows (`useCategoryOptions`), for the picker and for the filter of a list's column. */
  readonly optionsHook: string;
}

export function targetsOf(definition: EntityDefinition): Map<string, Target> {
  const targets = new Map<string, Target>();
  for (const field of definition.fields) {
    const target = field.reference === undefined ? undefined : definition.references[field.name];
    if (target !== undefined) {
      targets.set(field.name, {
        ...target,
        permission:
          target.readPermission ?? `${target.module ?? definition.module}.${target.plural ?? ""}.Read`,
        linked: target.plural !== undefined && target.page !== false,
        pickerFile: kebab(target.entity) + "-picker.tsx",
        component: target.entity + "Picker",
        namesHook: `use${target.entity}Names`,
        optionsHook: `use${target.entity}Options`,
      });
    }
  }
  return targets;
}

export const distinctTargets = (targets: Map<string, Target>): Target[] => {
  const seen = new Map<string, Target>();
  for (const target of targets.values()) {
    if (!seen.has(target.entity)) seen.set(target.entity, target);
  }
  return [...seen.values()];
};

export const byEntity = (a: Target, b: Target): number =>
  a.entity < b.entity ? -1 : a.entity > b.entity ? 1 : 0;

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
export function screenFiles(given: EntityDefinition): { readonly path: string; readonly text: string }[] {
  const definition = withoutOwnerColumn(given);
  const names = new Names(definition);
  const targets = targetsOf(definition);
  // Version 1 writes what it always wrote; version 2 also names a reference in the list (and the picker's file reads the names).
  const files = [
    { path: `${names.file}.tsx`, text: page(names, targets) },
    { path: `${names.file}.messages.ts`, text: messages(names) },
    { path: `${names.file}.test.tsx`, text: test(names, targets) },
  ];
  // One picker per entity that is referenced, shared by every entity of the module that holds its id.
  files.push(
    ...distinctTargets(new Map([...targets, ...lineTargetsOf(definition)])).map((t) => ({
      path: t.pickerFile,
      text: picker(t, definition.module),
    })),
    ...namedTargetsOf(targets, shownOf(definition)).map((t) => ({
      path: namesFileOf(t),
      text: namesReaderText(t, definition.module),
    })),
  );
  if (definition.import === true) {
    files.push(
      { path: `${names.file}.import.tsx`, text: importHook(names) },
      { path: `${names.file}.import.test.tsx`, text: importTest(names, targets) },
    );
  }
  // An owned entity reads the caller's departments and the names of owners from one file of the module, the same for every owned entity.
  if (definition.owner !== undefined) files.push({ path: "owners.tsx", text: ownersFile() });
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
  if (definition.menu !== false) {
    text = insertBefore(
      text,
      "// eolent:menu",
      `{ id: "${key}.menu.${route}", label: "${routeBase}.menu", route: "${key}.${route}", permission: "${module}.${plural}.Read" },`,
    );
  }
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
export function insertBefore(text: string, marker: string, ...lines: string[]): string {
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

export function converter(field: FieldDefinition): string {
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
    case "json":
      return "jsonOrNull";
    default:
      return "asText";
  }
}

const lengthOf = (field: FieldDefinition): number => field.length ?? 100;

/** The most characters of a `json` field whose definition names none (hub spec/api-conventions.md, "JSON fields"). */
const jsonDefaultLength = 20000;

/** The key of the label of one fixed value (`tracker.ticket.value.status.InProgress`). */
const valueKey = (key: string, field: FieldDefinition, value: string): string =>
  `${key}.value.${field.name}.${value}`;

/** A field of fixed values starts empty unless it is required and has a default: the empty choice is then never right. */
const hasEmptyChoice = (field: FieldDefinition): boolean => !(field.required && field.default !== undefined);

/** One field of a form; `read` is how the open record shows it (`readSide`), left out where there is only a form. */
export function spec(field: FieldDefinition, key: string, read = ""): string {
  const written = specOf(field, key, read);
  return field.readOnly === true ? written.replace(/ \},$/, ", readOnly: true },") : written;
}

/** The fields a form has: the ones the API takes a value for. */
export const formFieldsOf = (fields: readonly FieldDefinition[]): FieldDefinition[] =>
  fields.filter((f) => f.readOnly !== true);

function specOf(field: FieldDefinition, key: string, read: string): string {
  if (field.values !== undefined) {
    const options = [
      ...(hasEmptyChoice(field) ? [`{ value: "", label: t("${key}.noValue") }`] : []),
      ...field.values.map((v) => `{ value: "${v}", label: t("${valueKey(key, field, v)}") }`),
    ];
    const required = field.required ? ", required: true" : "";
    return `{ name: "${field.name}", label: t("${key}.field.${field.name}"), type: "select"${required}, options: [${options.join(", ")}]${read} },`;
  }
  let type: string | undefined;
  switch (field.type) {
    case "string":
      type =
        field.long === true || lengthOf(field) > 200
          ? "textarea"
          : field.name.toLowerCase() === "email"
            ? "email"
            : undefined;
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
    case "json":
      type = "json";
      break;
    default:
      type = undefined;
  }
  const required = field.required && field.type !== "bool" ? ", required: true" : "";
  const maxLength =
    field.type === "json"
      ? `, maxLength: ${String(field.length ?? jsonDefaultLength)}`
      : field.type === "string" && lengthOf(field) > 0
        ? `, maxLength: ${String(lengthOf(field))}`
        : "";
  const format = field.type === "guid" ? ', format: "guid"' : "";
  return `{ name: "${field.name}", label: t("${key}.field.${field.name}")${type === undefined ? "" : `, type: "${type}"`}${required}${maxLength}${format}${read} },`;
}

/** The specs of the entity's fields: those in no group first, then those of each group of the definition, in its order, each with its group's title. */
function specLines(e: EntityDefinition, key: string, line: (field: FieldDefinition) => string): string[] {
  const groups = e.groups ?? [];
  const byName = new Map(e.fields.map((f) => [f.name, f]));
  const grouped = new Set(groups.flatMap((g) => g.fields));
  return [
    ...e.fields.filter((f) => !grouped.has(f.name)).map(line),
    ...groups.flatMap((g) =>
      g.fields.flatMap((name) => {
        const field = byName.get(name);
        // The owner's property is named in the definition of some backends, and is not one of the user's fields.
        return field === undefined
          ? []
          : [line(field).replace(/ \},$/, `, group: t("${key}.group.${g.name}") },`)];
      }),
    ),
  ];
}

/** The name of the loaded record's property that holds the name of the record a reference points at (`ticketIdName`). */
const nameProperty = (field: FieldDefinition): string => `${field.name}Name`;

/** The variable that says whether the person may read the records of a target (`readsTickets`); version 2, where the permission is known. */
const readsOf = (target: Target): string => `reads${target.plural ?? ""}`;

/** How the open record shows a field, and for a reference the picker that the forms draw. */
export function readSide(
  names: Names,
  field: FieldDefinition,
  target: Target | undefined,
  key = `${names.moduleKey}.${names.camel}`,
): string {
  if (target === undefined) {
    if (field.values !== undefined) return "";
    switch (field.type) {
      case "int":
      case "long":
      case "decimal":
        return `, display: "number"${numberOptions(field)}`;
      case "bool":
        return ', display: "boolean"';
      case "date":
        return ', display: "date"';
      case "datetime":
        return ', display: "datetime"';
      case "guid":
        return ', display: "code"';
      default:
        return "";
    }
  }
  const e = names.definition;
  // Version 1 does not say where the page of the record is: its name is shown as text.
  const link =
    target.plural === undefined || !target.linked
      ? ""
      : `\n      ...(${readsOf(target)} ? ({ display: "record", recordBase: "/${kebab(target.plural)}" } as const) : {}),`;
  const alone = target.lookup === true && field.required;
  const picker = !(e.create || e.update)
    ? ""
    : alone
      ? `\n      picker: (field) => <${target.component} {...field} />,`
      : [
          "",
          "      picker: (field) => (",
          `        <${target.component}`,
          "          {...field}",
          ...(target.lookup === true
            ? []
            : [
                `          searchLabel={t("${key}.find.${field.name}")}`,
                `          moreLabel={t("${key}.pickMore")}`,
              ]),
          ...(field.required ? [] : [`          emptyLabel={t("${key}.pickNone")}`]),
          "        />",
          "      ),",
        ].join("\n");
  return `,\n      labelField: "${nameProperty(field)}",${link}${picker}\n   `;
}

/** The `load` of the open record: its read, and the names of the records it refers to. */
function load(names: Names, targets: ReadonlyMap<string, Target>, owner: OwnerParts): string {
  const e = names.definition;
  const row = names.camel;
  const read = (apiPath: string, idParam: string, id: string): string =>
    `client.get("/api/v1/${apiPath}/{${idParam}}", { path: { ${idParam}: ${id} }, signal })`;
  const ofLines = lineNames(names);
  if (targets.size === 0 && owner.load === undefined && ofLines === undefined)
    return `      load={(signal) => ${read(e.apiPath, e.idParam, "props.id")}}`;
  const properties = [
    ...[...targets.keys()].map((field) => `${field}Name`),
    ...(owner.load ? [owner.load.property] : []),
  ].join(", ");
  const open = [
    "      load={async (signal) => {",
    `        const ${row} = await ${read(e.apiPath, e.idParam, "props.id")};`,
    ...(ofLines?.code ?? []),
  ];
  const close = [
    `        return { ...${row}, ${[properties, ofLines?.property ?? ""].filter((p) => p !== "").join(", ")} };`,
    "      }}",
  ];
  if (properties === "") return [...open, ...close].join("\n");
  return [
    ...open,
    "        // The names of the records it refers to; one that cannot be read is shown by its id.",
    `        const [${properties}] = await Promise.all([`,
    ...[...targets].flatMap(([field, target]) => {
      const id = `textOf(${row}.${field})`;
      return [
        `          ${target.plural === undefined ? "" : `!${readsOf(target)} || `}${id} === ""`,
        "            ? undefined",
        `            : ${read(target.apiPath, target.idParam, id)}.then(`,
        `                (found) => ${nameCode(e.module, target.entity, target.display, "found")},`,
        "                () => undefined,",
        "              ),",
      ];
    }),
    ...(owner.load === undefined
      ? []
      : [
          "          // The owner's name, where the person may read it.",
          ...owner.load.lines(row).map((line) => `          ${line}`),
        ]),
    "        ]);",
    ...close,
  ].join("\n");
}

/** Version 2: the fields of the list's columns that are filtered by picking the record they refer to: a reference that is no lookup, to an entity whose Read permission the screens know. */
const pickedOf = (
  e: EntityDefinition,
  targets: ReadonlyMap<string, Target>,
  shown: readonly FieldDefinition[],
): ReadonlySet<string> =>
  new Set(
    e.definitionVersion === 2
      ? shown
          .map((f) => f.name)
          .filter((name) => {
            const target = targets.get(name);
            return target?.plural !== undefined && target.lookup !== true;
          })
      : [],
  );

/** The filter of a column that picks a record: offered to a person who may read the records it is picked from. */
function pickerFilterLines(field: FieldDefinition, target: Target): string[] {
  return [
    `      ...(${readsOf(target)}`,
    "        ? {",
    "            filter: {",
    '              kind: "custom" as const,',
    "              render: (control: GridFilterControl) => (",
    "                <PickerFilter>",
    `                  <${target.component}`,
    `                    id="filter-${field.name}"`,
    "                    label={control.label}",
    "                    searchLabel={control.label}",
    '                    moreLabel={t("shell.grid.more")}',
    "                    value={control.value}",
    "                    onChange={control.onChange}",
    '                    emptyLabel={t("shell.grid.any")}',
    "                  />",
    "                </PickerFilter>",
    "              ),",
    "            },",
    "          }",
    "        : {}),",
  ];
}

/** Whether the column of a field says what an export holds: a 64-bit whole number, which is no id and no reference. */
const exportsWholeNumber = (field: FieldDefinition): boolean =>
  field.type === "long" && field.name !== "id" && field.reference === undefined && field.values === undefined;

/** One column of the list: the row's name is the link to its record, a lookup's and a fixed list's values and a text can be filtered where the backend declares it (`declaredColumns` drops the rest). */
function column(
  names: Names,
  field: FieldDefinition,
  isDisplay: boolean,
  key: string,
  targets: ReadonlyMap<string, Target>,
  picked: ReadonlySet<string>,
): string {
  const row = names.camel;
  const value = `${row}.${field.name}`;
  const target = targets.get(field.name);
  let filter: string | undefined;
  if (field.values !== undefined) {
    const options = field.values.map((v) => `{ value: "${v}", label: t("${valueKey(key, field, v)}") }`);
    filter = `{ kind: "select", options: [${options.join(", ")}] }`;
  } else if (target?.lookup === true) {
    filter = `{ kind: "select", options: (${optionsOf(target)} ?? []).map((option) => ({ value: option.id, label: option.name })) }`;
  } else if (target === undefined && field.type === "string") {
    filter = '{ kind: "text" }';
  }
  const lines = [
    "    {",
    `      id: "${field.name}",`,
    `      header: t("${field.name === "id" ? `${key}.one` : `${key}.field.${field.name}`}"),`,
    ...(isDisplay ? ["      hideable: false,"] : []),
    ...(filter === undefined ? [] : [`      filter: ${filter},`]),
    ...(target !== undefined && picked.has(field.name) ? pickerFilterLines(field, target) : []),
    // A number of 64 bits may arrive as a string of digits: the file of an export still gets a number.
    ...(exportsWholeNumber(field) ? [`      value: (${row}) => wholeNumberCell(${value}),`] : []),
    ...(isScaled(field) && !isDisplay ? ["      numeric: true,"] : []),
  ];
  if (isDisplay) {
    const id = `${row}.id`;
    const { module, entity } = names.definition;
    // A key that is a reference names the row by the name of the record it refers to (its id where that is not read).
    const name =
      target?.plural === undefined
        ? nameCode(module, entity, field.name, row)
        : `${namesOf(target)}(textOf(${value}))`;
    // The id of the row is not what an export is to hold.
    if (field.name === "id") lines.push(`      value: (${row}) => ${name},`);
    lines.push(
      `      cell: (${row}) => (`,
      "        <RecordLink",
      `          base="/${names.route}"`,
      `          id={${id}}`,
      '          variant="ghost"',
      '          size="sm"',
      "          onSelect={() => {",
      `            open(${id});`,
      "          }}",
      "        >",
      `          {${name}}`,
      "        </RecordLink>",
      "      ),",
    );
  } else if (isScaled(field)) {
    // Written as the record's page writes it: a list of amounts is even.
    lines.push(
      `      cell: (${row}) => (`,
      `        <RecordValue spec={{ name: "${field.name}", label: "", display: "number"${numberOptions(field)} }} record={${row}} />`,
      "      ),",
    );
  } else {
    const [first, ...rest] = plainValue(field, value, key, targets, "      ");
    lines.push(
      rest.length === 0
        ? `      cell: (${row}) => ${first ?? ""},`
        : `      cell: (${row}) =>\n        ${first ?? ""}`,
      ...rest.map((line, at) => (at === rest.length - 1 ? `${line},` : line)),
    );
  }
  lines.push("    },");
  return lines.join("\n");
}

/** A number whose definition says how it is written: the places of a decimal, or no grouping. */
export const writesNumber = (field: FieldDefinition): boolean => isScaled(field) || field.grouping === false;

/** A decimal whose definition says its places. */
export const isScaled = (field: FieldDefinition): boolean =>
  field.type === "decimal" && field.scale !== undefined;

/** What the `number` display of a field is told besides: the places a column of amounts is even with, and no grouping for a number people use. */
const numberOptions = (field: FieldDefinition): string =>
  (isScaled(field) ? `, decimals: ${String(Math.min(field.scale ?? 2, 2))}` : "") +
  (field.grouping === false ? ", grouping: false" : "");

/** The column of a total of the lines: aligned to the end and written like the record's page writes it. */
function totalColumn(e: EntityDefinition, total: FieldDefinition, key: string): string {
  const row = e.entity.charAt(0).toLowerCase() + e.entity.slice(1);
  const scale = e.lines?.totals.find((c) => c.name === total.name)?.scale;
  const decimals = total.type === "decimal" ? `, decimals: ${String(Math.min(scale ?? 2, 2))}` : "";
  return [
    "    {",
    `      id: "${total.name}",`,
    `      header: t("${key}.field.${total.name}"),`,
    "      numeric: true,",
    `      cell: (${row}) => (`,
    `        <RecordValue spec={{ name: "${total.name}", label: "", display: "number"${decimals} }} record={${row}} />`,
    "      ),",
    "    },",
  ].join("\n");
}

/** What a list shows for a field that is not the row's name, as an expression of one or more lines: a yes or no, the label of a fixed value, a moment in the reader's culture, the name of a referred record (version 2), or the text. */
function plainValue(
  field: FieldDefinition,
  value: string,
  key: string,
  targets: ReadonlyMap<string, Target>,
  indent: string,
): string[] {
  if (field.type === "bool") return [`${value} === null ? "" : t(${value} ? "${key}.yes" : "${key}.no")`];
  if (field.values !== undefined)
    return [`textOf(${value}) === "" ? "" : t("${key}.value.${field.name}." + textOf(${value}))`];
  // `dateTime` is the function of `useDateTime`, which the component that holds the cell asks for.
  if (field.type === "datetime") return [`dateTime(textOf(${value}))`];
  const target = targets.get(field.name);
  if (target?.plural !== undefined) {
    const id = `textOf(${value})`;
    const names = namesOf(target);
    if (!target.linked) return [`${id} === "" ? "" : ${names}(${id})`];
    return [
      `${id} === "" ? "" : (`,
      `${indent}    <Allowed permission="${target.permission}" fallback={${names}(${id})}>`,
      `${indent}      <RecordLink base="/${kebab(target.plural)}" id={${id}}>`,
      `${indent}        {${names}(${id})}`,
      `${indent}      </RecordLink>`,
      `${indent}    </Allowed>`,
      `${indent}  )`,
    ];
  }
  return [`textOf(${value})`];
}

/** A cell of a section's table for a field that is not the row's name. */
export function plainCell(
  field: FieldDefinition,
  value: string,
  key: string,
  targets: ReadonlyMap<string, Target>,
  indent: string,
): string {
  // Written as the list and the record's page write it; the section's file imports RecordValue (`writesNumber`).
  if (writesNumber(field)) {
    const record = value.slice(0, value.lastIndexOf("."));
    return [
      `${indent}<TableCell${isScaled(field) ? " numeric" : ""}>`,
      `${indent}  <RecordValue spec={{ name: "${field.name}", label: "", display: "number"${numberOptions(field)} }} record={${record}} />`,
      `${indent}</TableCell>`,
    ].join("\n");
  }
  const [first, ...rest] = plainValue(field, value, key, targets, indent);
  if (rest.length === 0) return `${indent}<TableCell>{${first ?? ""}}</TableCell>`;
  const last = rest.pop() ?? "";
  return [
    `${indent}<TableCell>`,
    `${indent}  {${first ?? ""}`,
    ...rest,
    `${last}}`,
    `${indent}</TableCell>`,
  ].join("\n");
}

/** The variable that holds the rows of a lookup on a page (`categoryOptions`). */
const optionsOf = (target: ReferenceTargetDefinition): string =>
  target.entity.charAt(0).toLowerCase() + target.entity.slice(1) + "Options";

/** The variable that holds the names of a target's records on a page (`ticketNames`). */
export const namesOf = (target: ReferenceTargetDefinition): string =>
  target.entity.charAt(0).toLowerCase() + target.entity.slice(1) + "Names";

/** Whether the records carry `createdAt`: always, except in some imported tables. */
export const hasCreated = (e: EntityDefinition): boolean => e.createdAt !== false;

const showsMoments = (e: EntityDefinition): boolean => {
  const display = displayOf(e).name;
  return shownOf(e).some((f) => f.type === "datetime" && f.name !== display);
};

/** The title of the open record: its name; for a key that is a reference, the name its load read. */
function titleCode(e: EntityDefinition, display: FieldDefinition, record: string): string {
  const name = nameCode(e.module, e.entity, display.name, record);
  return display.reference === undefined ? name : `${record}.${display.name}Name ?? ${name}`;
}

/** Version 2, `bulk` (hub ADR 0051): who may, and the fields one value can be given to. */
function bulkHooks(e: EntityDefinition): string {
  if (e.bulk === undefined) return "";
  const remove = e.deletePermission === "Delete" ? "" : `, "${e.deletePermission}"`;
  const change = e.bulk.change ?? [];
  return [
    `  const bulkAccess = useBulkAccess("${e.module}.${e.plural}"${remove});`,
    ...(change.length === 0
      ? []
      : [
          `  const bulkFields = use${e.entity}Specs().filter((spec) => [${change.map((name) => `"${name}"`).join(", ")}].includes(spec.name));`,
        ]),
  ].join("\n");
}

/** The test of several records at once: the delete of the chosen ones, and the refusal that names what stops it. */
function bulkTests(names: Names): string {
  const e = names.definition;
  if (e.bulk === undefined || !e.delete) return "";
  return [
    "",
    "",
    '  it("deletes the chosen @pluralwords@ in one request with their versions, or says why none was", async () => {',
    "    const { client, calls } = fakeClient({",
    '      "GET /api/v1/@plural@": list([@entity@]),',
    '      "POST /api/v1/@plural@/actions/delete-many": () => ({',
    "        changed: 0,",
    "        items: [],",
    '        errors: [{ row: 1, id: @entity@.id, code: "@Module@.@Entity@.Refused", detail: "A rule refuses it." }],',
    "      }),",
    "    });",
    `    page(client, [...readAndCreate, "@Module@.@Plural@.${e.deletePermission}", "@Module@.@Plural@.DeleteMany"]);`,
    '    await screen.findByRole("link", { name: "@DisplayValue@" });',
    '    fireEvent.click(screen.getByRole("button", { name: "Select all" }));',
    '    fireEvent.click(screen.getByRole("button", { name: "Delete" }));',
    '    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));',
    '    expect((await screen.findByRole("alert")).textContent).toContain("A rule refuses it.");',
    '    const sent = calls.find((c) => c.method === "POST")?.options as { body: unknown };',
    "    expect(sent.body).toEqual({ items: [{ id: @entity@.id, version: @entity@.version }] });",
    "  });",
  ].join("\n");
}

/** The testing library's `within`, which the test of several records reads a dialog with. */
function withWithin(text: string): string {
  return text.replace(/import \{ ([^}]*) \} from "@testing-library\/react";/, (line, imported: string) =>
    imported.split(", ").includes("within")
      ? line
      : `import { ${imported}, within } from "@testing-library/react";`,
  );
}

/** The `bulk` of the list page: the calls the entity has. */
function bulkOption(names: Names, display: FieldDefinition): string {
  const e = names.definition;
  if (e.bulk === undefined) return "";
  const actions = `"/api/v1/${e.apiPath}/actions/`;
  const items = "body: { items: [...items] }";
  const row = names.camel;
  return [
    "    bulk: {",
    "      access: bulkAccess,",
    `      nameOf: (${row}) => ${nameCode(e.module, e.entity, display.name, row)},`,
    `      versionOf: (${row}) => ${row}.version,`,
    ...(e.softDelete === true ? ["      deleted: showDeleted,"] : []),
    ...(e.delete ? [`      deleteMany: (items) => client.post(${actions}delete-many", { ${items} }),`] : []),
    ...(e.softDelete === true
      ? [`      restoreMany: (items) => client.post(${actions}restore-many", { ${items} }),`]
      : []),
    ...((e.bulk.change ?? []).length === 0
      ? []
      : [
          "      change: {",
          "        fields: bulkFields,",
          "        run: (items, name, value) =>",
          `          client.post(${actions}change-many", {`,
          "            body: {",
          "              items: [...items],",
          `              set: { [name]: converters[name as keyof typeof converters](value) } as operations["${e.operationPrefix}ChangeMany"]["requestBody"]["content"]["application/json"]["set"],`,
          "            },",
          "          }),",
          "      },",
        ]),
    "    },",
  ].join("\n");
}

function page(names: Names, targets: Map<string, Target>): string {
  const e = names.definition;
  const key = `${names.moduleKey}.${names.camel}`;
  const owner = ownerParts(e, key, names.camel);
  // A department-owned entity names its department in the request bodies: one more field there, which is not among the listed ones.
  const ownerField = ownerFieldOf(e);
  const fields = ownerField === undefined ? e.fields : [...e.fields, ownerField];
  const display = displayOf(e);
  const used = new Set<string>(["textOf"]);
  if (e.create) used.add("createBodyOf");
  if (e.lines !== undefined && (e.create || e.update)) {
    used.add("createBodyOf");
    if (e.update) used.add("valuesOfRecord");
    for (const field of formFieldsOf(e.lines.fields)) used.add(converter(field));
  }
  if (e.lines !== undefined && lineTargetsOf(e).size > 0) used.add("textOf");
  if (e.update) used.add("valuesOfRecord");
  if (e.create || e.update) {
    for (const field of formFieldsOf(fields)) used.add(converter(field));
  }
  const shown = shownOf(e);
  // A total of the lines is a column of its own: the list carries it.
  const totals: FieldDefinition[] = (e.lines?.totals ?? []).map((c) => ({ ...c, required: false }));
  // A moment in a list is written for the reader's culture, as on the record's page.
  const moments = showsMoments(e);
  // The columns sit inside the options of useListPage, four spaces deeper than a statement.
  const picked = pickedOf(e, targets, shown);
  const pickedTargets = distinctTargets(new Map([...targets].filter(([name]) => picked.has(name)))).sort(
    byEntity,
  );
  const cells = shown.map((f) => column(names, f, f.name === display.name, key, targets, picked));
  const createdColumn = `id: "createdAt", header: t("shell.grid.created"), cell: (${names.camel}) => date(${names.camel}.createdAt)`;
  // Where the definition says the columns, the moment of creation stands where it is named among them.
  if (e.columns !== undefined && listsCreated(e)) {
    const before = e.columns.slice(0, e.columns.indexOf("createdAt"));
    cells.splice(
      1 + shown.slice(1).filter((f) => before.includes(f.name)).length,
      0,
      `    { ${createdColumn} },`,
    );
  }
  const columns = cells
    .concat(totals.map((f) => totalColumn(e, f, key)))
    .concat(
      owner.column === ""
        ? []
        : [
            owner.column
              .split("\n")
              .map((line) => `    ${line}`)
              .join("\n"),
          ],
    )
    .join("\n")
    .split("\n")
    .map((line) => (line === "" ? line : `    ${line}`))
    .join("\n");
  // The lookups the shown columns filter by: all their rows, read once.
  const filterLookups = distinctTargets(
    new Map([...targets].filter(([name, t]) => t.lookup === true && shown.some((f) => f.name === name))),
  ).sort(byEntity);
  // Version 2: the names of the records the shown references point at, read once per distinct id.
  const namedTargets = namedTargetsOf(targets, shown);
  // The names come from the rows the page loaded, after the columns are made: the cells read them through a ref.
  const namesBefore = namedTargets.flatMap((t) => [
    `  const ${namesOf(t)}Ref = useRef<(id: string) => string>(() => "");`,
    `  const ${namesOf(t)} = useCallback((id: string): string => ${namesOf(t)}Ref.current(id), []);`,
  ]);
  namesBefore.push(...namedTargets.map((t) => `  const ${readerOf(t)} = ${readerHookOf(t)}();`));
  namesBefore.push(...filterLookups.map((t) => `  const ${optionsOf(t)} = ${t.optionsHook}();`));
  namesBefore.push(...pickedTargets.map((t) => `  const ${readsOf(t)} = usePermission("${t.permission}");`));
  const namesAfter = namedTargets.map((t) => {
    const fields = shown.filter((f) => targets.get(f.name)?.entity === t.entity);
    const ids = fields.map((f) => `textOf(${names.camel}.${f.name})`).join(", ");
    return `  ${namesOf(t)}Ref.current = ${t.namesHook}(page.items.flatMap((${names.camel}) => [${ids}]).filter((id) => id !== ""));`;
  });
  // What an export writes instead of the ids of those columns.
  const linked = shown.flatMap((f) => {
    const target = namedTargets.find((t) => t.entity === targets.get(f.name)?.entity);
    return target === undefined ? [] : [`${f.name}: ${readerOf(target)}`];
  });
  if (owner.exportName !== undefined) linked.push(owner.exportName);
  // A list carries no long text and no JSON field, so neither does its export: the export names what it left out.
  const leftOut = e.fields.filter((f) => !listed(f)).map((f) => `t("${key}.field.${f.name}")`);
  const exportNames = [
    ...(linked.length === 0 ? [] : [`    exportNames: { ${linked.join(", ")} },`]),
    ...(leftOut.length === 0 ? [] : [`    exportLeftOut: [${leftOut.join(", ")}],`]),
  ].join("\n");
  // Version 2: whether the person may read the records it refers to; their names are read and link to their pages only then.
  const reads = distinctTargets(targets)
    .filter((t) => t.plural !== undefined)
    .sort(byEntity)
    .map((t) => `  const ${readsOf(t)} = usePermission("${t.permission}");`);
  // The fields use it for the link to a record's page only; a target without one has none.
  const specReads = distinctTargets(targets)
    .filter((t) => t.linked)
    .sort(byEntity)
    .map((t) => `  const ${readsOf(t)} = usePermission("${t.permission}");`);
  const defaultLoad = [
    "    load: (query, signal) =>",
    `      client.get("/api/v1/${e.apiPath}", {`,
    `        query: ${listQuery(e)},`,
    "        sort: query.sort,",
    "        ...(Object.keys(query.filter).length === 0 ? {} : { filter: query.filter }),",
    "        signal,",
    "      }),",
  ].join("\n");
  const tokens = new Map<string, string>([
    [
      "@@IMPORTS@@",
      imports(
        e,
        [...used].sort(ordinal),
        new Map([...targets, ...lineTargetsOf(e)]),
        namedTargets,
        filterLookups,
        pickedTargets,
        owner,
      ),
    ],
    [
      "@@SEARCH@@",
      e.search === true
        ? "    searchable: true,"
        : "    // A search box (`searchable: true`) also needs `q: query.q` in the query below, where the list operation takes `q`.",
    ],
    ["@@NAMES_BEFORE@@", namesBefore.join("\n")],
    ["@@EXPORT_NAMES@@", exportNames],
    ["@@IMPORT_HOOK@@", e.import === true ? `  const importRows = use${e.entity}Import();` : ""],
    ["@@IMPORT_ROWS@@", e.import === true ? "    importRows," : ""],
    ["@@EXTERNAL_LIST@@", e.externalChanges === true ? "    externalChanges: true," : ""],
    ["@@EXTERNAL_RECORD@@", e.externalChanges === true ? "      externalChanges" : ""],
    ["@@NAMES_AFTER@@", [...namesAfter, ...owner.after].join("\n")],
    [
      "@@COLUMN_DEPS@@",
      [
        "declared",
        "t",
        ...(listsCreated(e) ? ["date"] : []),
        ...(moments ? ["dateTime"] : []),
        ...namedTargets.map(namesOf),
        ...filterLookups.map(optionsOf),
        ...pickedTargets.map(readsOf),
        ...owner.columnDeps,
      ].join(", "),
    ],
    // The pieces of an owned entity (the definition's `owner`); an entity that is not owned gets the page it always got.
    ["@@SPECS_PARAMS@@", ""],
    ["@@NEW_SPECS_ARG@@", ""],
    ["@@OWNER_SPEC_HOOKS@@", ""],
    ["@@OWNER_LIST_HOOKS@@", ""],
    ["@@OWNER_TOOLBAR@@", ""],
    ["@@OWNER_DETAIL_HOOKS@@", ""],
    ["@@SOFT_LIST_HOOKS@@", ""],
    ["@@SOFT_COLUMNS@@", ""],
    ["@@SOFT_DETAIL_HOOKS@@", ""],
    ["@@LIST_DEPS@@", "client"],
    ["@@LIST_LOAD@@", defaultLoad],
    ...owner.tokens,
    // Version 2: the markers where the sections of the entities that refer to this one go (registerSection).
    ["@@SECTION_IMPORTS@@", e.definitionVersion === 2 ? sectionImportsMarker : ""],
    [
      "@@RELATED@@",
      e.definitionVersion === 2
        ? `      related={[\n${filesPart(e)}        ${relatedMarker}\n${historyPart(names)}      ]}`
        : "",
    ],
    ...newFilesTokens(e),
    [
      "@@FILES_PERMISSIONS@@",
      e.attachments === true
        ? `  const canChangeFiles = usePermission("${e.module}.${e.plural}.Update");`
        : "",
    ],
    // The detail uses `t` for its remove question, for the title of its files part and for a name by a short id.
    [
      "@@DETAIL_T@@",
      e.delete ||
      e.attachments === true ||
      e.history === true ||
      e.display === "id" ||
      [...targets.values(), ...lineTargetsOf(e).values()].some((t) => t.display === "id")
        ? "  const t = useT();"
        : "",
    ],
    ["@@TITLE@@", titleCode(e, display, names.camel)],
    ["@@READS@@", reads.join("\n")],
    ["@@SPEC_READS@@", specReads.join("\n")],
    ["@@LOAD@@", load(names, targets, owner)],
    [
      "@@NAMED_TYPE@@",
      targets.size === 0 && owner.load === undefined
        ? ""
        : ` & { ${[...targets.keys(), ...(owner.load ? [owner.load.property.replace(/Name$/, "")] : [])].map((field) => `readonly ${field}Name?: string | undefined`).join("; ")} }`,
    ],
    ["@@A_FORM@@", e.create ? "a form to create one, " : ""],
    ["@@THE_FORM@@", e.create ? "the form of a new one, " : ""],
    [
      "@@CONVERTERS@@",
      formFieldsOf(fields)
        .map((f) => `  ${f.name}: ${converter(f)},`)
        .join("\n"),
    ],
    [
      "@@KINDS@@",
      formFieldsOf(fields)
        // A JSON value is turned into text by the kit (`jsonText` in `valuesOf` below).
        .filter((f) => f.type !== "json")
        .map((f) => `  ${f.name}: "${f.type === "datetime" ? "datetime" : "text"}",`)
        .join("\n"),
    ],
    [
      "@@SPECS@@",
      [
        ...specLines(e, key, (f) => "    " + spec(f, key, readSide(names, f, targets.get(f.name)))),
        ...(e.owner === undefined ? [] : ["    ...owner,"]),
      ].join("\n"),
    ],
    ["@@COLUMNS@@", columns],
    ["@@DEFAULTS@@", defaultsOf(formFieldsOf(fields))],
    ["@@BULK_HOOKS@@", bulkHooks(e)],
    ["@@BULK@@", bulkOption(names, display)],
    [
      "@@NEW_SPECS_FILTER@@",
      fields.some((f) => f.readOnly === true) ? ".filter((spec) => spec.readOnly !== true)" : "",
    ],
    [
      "@@DATE_HOOK@@",
      [
        ...(listsCreated(e) ? ["  const date = useDate();"] : []),
        ...(moments ? ["  const dateTime = useDateTime();"] : []),
      ].join("\n"),
    ],
    ["@@CREATED_COLUMN@@", e.columns === undefined && hasCreated(e) ? `        { ${createdColumn} },` : ""],
    ["@@REMOVE_PERMISSION@@", removePermission],
  ]);
  let template = resource("page.tsx");
  if (e.softDelete === true) {
    applySoftDelete(tokens);
    template = softDeleteTemplate(template);
  }
  if (e.lines !== undefined) template = applyLines(template, names);
  const text = withoutUnusedTextOf(applyHistory(fill(template, names, tokens), names));
  // Only the update form reads the values of the open record back as text.
  return e.update ? withJsonValues(text, names.camel, formFieldsOf(fields)) : text;
}

/** The text of a JSON field of the open record is made by the kit: the `kinds` of `fields.ts` know only texts and moments. */
function withJsonValues(text: string, record: string, fields: readonly FieldDefinition[]): string {
  const json = fields.filter((f) => f.type === "json").map((f) => `${f.name}: jsonText(${record}.${f.name})`);
  if (json.length === 0) return text;
  const plain = `valuesOfRecord(${record}, kinds),`;
  // Without the marker an edit of the field would silently not be sent.
  if (!text.includes(plain)) throw new Error(`The detail page has no "${plain}" to add the JSON fields to.`);
  return text.replace(plain, () => `({ ...valuesOfRecord(${record}, kinds), ${json.join(", ")} }),`);
}

/** Version 2, `softDelete` (hub ADR 0039): the hooks, the columns, the toolbar choice and the changed load of the list, and the hooks of the detail. The pieces of an owned entity are kept and extended. */
function applySoftDelete(tokens: Map<string, string>): void {
  const get = (token: string): string => tokens.get(token) ?? "";
  tokens.set(
    "@@SOFT_LIST_HOOKS@@",
    [
      "  // Soft delete (hub ADR 0039): the Deleted view is for a person who may restore or purge; the server decides what anyone may do.",
      '  const softDelete = useSoftDeleteAccess("@Module@.@Plural@");',
      "  const [showDeleted, setShowDeleted] = useDeletedScope(softDelete);",
      "  const deletedRows = useDeletedRows<@Entity@Row>({",
      "    access: softDelete,",
      '    restore: (@entity@) => client.post("/api/v1/@plural@/{@idParam@}/actions/restore", { path: { @idParam@: @entity@.id } }),',
      '    purge: (@entity@) => client.post("/api/v1/@plural@/{@idParam@}/actions/purge", { path: { @idParam@: @entity@.id } }),',
      "  });",
    ].join("\n"),
  );
  tokens.set("@@SOFT_COLUMNS@@", "        ...(showDeleted ? deletedRows.columns : []),");
  tokens.set("@@LIST_DEPS@@", `${get("@@LIST_DEPS@@")}, showDeleted, deletedRows.changes`);
  tokens.set("@@COLUMN_DEPS@@", `${get("@@COLUMN_DEPS@@")}, showDeleted, deletedRows.columns`);
  const plainFilter = "...(Object.keys(query.filter).length === 0 ? {} : { filter: query.filter }),";
  tokens.set(
    "@@LIST_LOAD@@",
    get("@@LIST_LOAD@@")
      .split(plainFilter)
      .join(
        '...(showDeleted ? { filter: { ...query.filter, deleted: "true" as const } } : Object.keys(query.filter).length === 0 ? {} : { filter: query.filter }),',
      ),
  );
  const choice =
    "softDelete.canSeeDeleted ? <DeletedScopeFilter value={showDeleted} onChange={setShowDeleted} /> : undefined";
  const owned = get("@@OWNER_TOOLBAR@@");
  if (owned === "") {
    tokens.set(
      "@@OWNER_TOOLBAR@@",
      `    // The choice is for a person who may restore or purge: the deleted list answers 403 to anyone else.\n    toolbar: ${choice},`,
    );
  } else {
    const at = owned.lastIndexOf("    toolbar: ");
    const expression = owned.slice(at + "    toolbar: ".length).replace(/,\s*$/, "");
    tokens.set(
      "@@OWNER_TOOLBAR@@",
      `${owned.slice(0, at)}    toolbar: (\n      <>\n        {${expression}}\n        {${choice}}\n      </>\n    ),`,
    );
  }
  tokens.set(
    "@@SOFT_DETAIL_HOOKS@@",
    [
      '  const softDelete = useSoftDeleteAccess("@Module@.@Plural@");',
      "  // The API answers 404 for a deleted record and cannot filter the deleted list by id: the notice looks for the record in it, page by page.",
      "  const findDeletedRecord = useCallback(",
      "    (signal: AbortSignal) =>",
      "      findDeleted(",
      "        props.id,",
      "        (cursor, pageSignal) =>",
      '          client.get("/api/v1/@plural@", {',
      "            query: pageParameters({ ...(cursor === undefined ? {} : { cursor }), limit: 200 }, 200),",
      '            filter: { deleted: "true" },',
      "            signal: pageSignal,",
      "          }),",
      "        signal,",
      "      ),",
      "    [client, props.id],",
      "  );",
    ].join("\n"),
  );
}

/** The places of the page template that a soft-deleted entity changes. */
function softDeleteTemplate(template: string): string {
  const swap = (text: string, from: string, to: string): string => {
    if (!text.includes(from)) throw new Error(`the page template has no ${from.trim()}`);
    return text.replace(from, () => to);
  };
  let text = template;
  text = swap(
    text,
    '      none: t("@modulekey@.@entitykey@.none"),',
    '      none: showDeleted ? t("shell.deleted.none") : t("@modulekey@.@entitykey@.none"),',
  );
  text = swap(
    text,
    '        success: t("@modulekey@.@entitykey@.removed"),\n',
    [
      '        success: t("@modulekey@.@entitykey@.removed"),',
      "        // The server keeps the record: a person who may restore it gets Undo for a few seconds instead of a question.",
      "        undo: {",
      '          permission: "@Module@.@Plural@.Restore",',
      '          label: t("shell.deleted.undo"),',
      '          run: (@entity@) => client.post("/api/v1/@plural@/{@idParam@}/actions/restore", { path: { @idParam@: @entity@.id } }),',
      "        },",
      "",
    ].join("\n"),
  );
  text = swap(
    text,
    "      onChanged={props.onChanged}\n",
    [
      "      // A deleted record answers 404: a person who may restore or purge sees a notice with those buttons instead.",
      "      notFound={(problem, reload) => (",
      "        <DeletedRecordNotice",
      "          problem={problem}",
      "          access={softDelete}",
      "          find={findDeletedRecord}",
      '          restore={() => client.post("/api/v1/@plural@/{@idParam@}/actions/restore", { path: { @idParam@: props.id } })}',
      '          purge={() => client.post("/api/v1/@plural@/{@idParam@}/actions/purge", { path: { @idParam@: props.id } })}',
      "          onRestored={() => {",
      "            reload();",
      "            props.onChanged();",
      "          }}",
      "          onPurged={() => {",
      "            props.onChanged();",
      "            props.onClose();",
      "          }}",
      "        />",
      "      )}",
      "      onChanged={props.onChanged}",
      "",
    ].join("\n"),
  );
  text = swap(
    text,
    "  return page.element;",
    "  return (\n    <>\n      {page.element}\n      {deletedRows.dialog}\n    </>\n  );",
  );
  return text;
}

export const ordinal = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** What the create form starts with: a checkbox unchecked, a field of fixed values at its default. */
export function defaultsOf(fields: readonly FieldDefinition[]): string {
  const starts = fields.flatMap((f) =>
    f.type === "bool" ? [`${f.name}: "false"`] : f.default === undefined ? [] : [`${f.name}: "${f.default}"`],
  );
  return starts.length === 0 ? "" : " " + starts.join(", ") + " ";
}

/** The create form of an entity with `attachments`: a chooser for files that follow the record once it is saved (decision FA4), only for a person who may update the entity. */
function newFilesTokens(e: EntityDefinition): [string, string][] {
  const on = e.create && e.attachments === true;
  const record = e.entity.charAt(0).toLowerCase() + e.entity.slice(1);
  return [
    [
      "@@NEW_FILES_STATE@@",
      on
        ? `  const newFiles = useFilesAtCreation();\n  const canAddFiles = usePermission("${e.module}.${e.plural}.Update");`
        : "",
    ],
    ["@@NEW_FILES_ASYNC@@", on ? "async " : ""],
    [
      "@@NEW_FILES_SEND@@",
      on
        ? [
            "              // A form closed while the files were on their way does not move the page to the new record.",
            "              if (canAddFiles) {",
            "                const open = await newFiles.send((file, signal) =>",
            `                  client.upload("/api/v1/${e.apiPath}/{${e.idParam}}/files", { path: { ${e.idParam}: ${record}.id }, file, signal }),`,
            "                );",
            "                if (!open) {",
            "                  return;",
            "                }",
            "              }",
          ].join("\n")
        : "",
    ],
    ["@@NEW_FILES_BUSY@@", on ? " || newFiles.sending" : ""],
    [
      "@@NEW_FILES_FIELD@@",
      on
        ? "        {canAddFiles && <FilesToAdd files={newFiles.files} onChange={newFiles.setFiles} disabled={change.pending || newFiles.sending} sending={newFiles.sending} onCancel={newFiles.cancel} />}"
        : "",
    ],
  ];
}

/** Version 2 with `attachments`: the part of the record's page that shows its files; the calls are typed from the entity's own operations. */
function filesPart(e: EntityDefinition): string {
  if (e.attachments !== true) return "";
  const base = `/api/v1/${e.apiPath}/{${e.idParam}}/files`;
  const path = (id: string, extra = ""): string => `{ ${e.idParam}: ${id}${extra} }`;
  const row = e.entity.charAt(0).toLowerCase() + e.entity.slice(1);
  return [
    "        {",
    '          id: "files",',
    '          title: t("shell.files.title"),',
    `          permission: "${e.module}.${e.plural}.Read",`,
    `          render: (${row}) => (`,
    "            <RecordFiles",
    `              list={(cursor, signal) =>`,
    `                client.get("${base}", {`,
    `                  path: ${path(`${row}.id`)},`,
    "                  query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },",
    "                  signal,",
    "                })",
    "              }",
    "              download={(file, signal) =>",
    `                client.download("${base}/{fileId}/content", { path: ${path(`${row}.id`, ", fileId: file.id")}, signal })`,
    "              }",
    "              {...(canChangeFiles",
    "                ? {",
    "                    upload: (file, progress, signal) =>",
    `                      client.upload("${base}", {`,
    `                        path: ${path(`${row}.id`)},`,
    "                        file,",
    "                        signal,",
    "                        onProgress: ({ loaded, total }) => {",
    "                          progress(loaded, total);",
    "                        },",
    "                      }),",
    "                    remove: (file) =>",
    `                      client.delete("${base}/{fileId}", { path: ${path(`${row}.id`, ", fileId: file.id")} }),`,
    "                  }",
    "                : {})}",
    "            />",
    "          ),",
    "        },",
    "",
  ].join("\n");
}

function imports(
  e: EntityDefinition,
  used: string[],
  targets: Map<string, Target>,
  namedTargets: readonly Target[],
  filterLookups: readonly Target[],
  pickedTargets: readonly Target[],
  owner: OwnerParts,
): string {
  const edit = e.create || e.update;
  const lines: string[] = [];
  const react = [
    "useCallback",
    ...(namedTargets.length > 0 || owner.imports.react.includes("useRef") ? ["useRef"] : []),
    ...(e.create && e.lines !== undefined ? ["useEffect"] : []),
    ...(e.create ? ["useState"] : []),
  ];
  lines.push(`import { ${react.join(", ")} } from "react";`);
  lines.push('import type { ReactNode } from "react";');
  if (e.update || e.delete) lines.push('import { ifMatch } from "@eolent/api-client";');
  const core: string[] = [];
  if (e.create || namedTargets.some((t) => t.linked)) core.push("Allowed");
  if (
    [...targets.values()].some((t) => t.plural !== undefined) ||
    e.attachments === true ||
    owner.imports.core.includes("usePermission")
  )
    core.push("usePermission");
  if (owner.imports.core.includes("useAccess")) core.push("useAccess");
  core.sort(ordinal);
  if (core.length > 0) lines.push(`import { ${core.join(", ")} } from "@eolent/core/react";`);
  const shell = [
    "RecordLink",
    "RecordSection",
    ...(e.attachments === true ? ["RecordFiles"] : []),
    ...(e.history === true ? ["RecordHistory"] : []),
    ...(e.attachments === true && e.create ? ["FilesToAdd", "useFilesAtCreation"] : []),
    ...(e.softDelete === true
      ? [
          "DeletedRecordNotice",
          "DeletedScopeFilter",
          "findDeleted",
          "useDeletedRows",
          "useDeletedScope",
          "useSoftDeleteAccess",
        ]
      : []),
    "declaredColumns",
    "pageParameters",
    ...(e.bulk === undefined ? [] : ["useBulkAccess"]),
    ...(listsCreated(e) ? ["useDate"] : []),
    ...(showsMoments(e) ? ["useDateTime"] : []),
    "useListPage",
    "useT",
    ...(shownOf(e).some(exportsWholeNumber) ? ["wholeNumberCell"] : []),
    ...owner.imports.shell,
    ...lineShellImports(e),
  ];
  if (e.create) shell.push("ProblemAlert", "useCreateRequest");
  shell.sort(ordinal);
  lines.push(`import { ${shell.join(", ")} } from "@eolent/shell";`);
  const json = formFieldsOf(e.fields).filter((f) => f.type === "json");
  const fromForms = [
    ...(e.create ? ["Fields", "FormActions", "useValidation"] : []),
    ...(pickedTargets.length > 0 ? ["PickerFilter"] : []),
    ...(json.length > 0 && edit ? ["jsonOrNull"] : []),
    ...(json.length > 0 && e.update ? ["jsonText"] : []),
    ...((e.lines?.totals.length ?? 0) > 0 ||
    shownOf(e).some((f) => f.name !== displayOf(e).name && isScaled(f))
      ? ["RecordValue"]
      : []),
  ].sort(ordinal);
  if (fromForms.length > 0) lines.push(`import { ${fromForms.join(", ")} } from "@eolent/shell/forms";`);
  const values = e.create || (e.update && e.lines !== undefined);
  lines.push(`import type { ${values ? "FieldSpec, Values" : "FieldSpec"} } from "@eolent/shell/forms";`);
  if (e.create) {
    lines.push('import { useChange } from "@eolent/shell/data";');
    lines.push('import { Button, Dialog, Stack } from "@eolent/ui";');
  }
  if (pickedTargets.length > 0) lines.push('import type { GridFilterControl } from "@eolent/ui";');
  lines.push(importLine("useAppClient", "../../client-context.tsx"));
  lines.push(importLine("operations", "../../generated/schema.d.ts", "type"));
  lines.push(importLine("lists", "../../generated/lists.ts"));
  // The converter of a JSON field is the kit's, not the application's `fields.ts`.
  lines.push(importLine(used.filter((name) => name !== "jsonOrNull").join(", "), "../fields.ts"));
  lines.push(
    ...distinctTargets(targets)
      .sort(byEntity)
      .flatMap((t) => {
        const used = [
          ...(edit || pickedTargets.some((p) => p.entity === t.entity) ? [t.component] : []),
          ...(namedTargets.some((n) => n.entity === t.entity) ? [t.namesHook] : []),
          ...(filterLookups.some((n) => n.entity === t.entity) ? [t.optionsHook] : []),
        ];
        return used.length === 0 ? [] : [importLine(used.join(", "), `./${t.pickerFile}`)];
      }),
  );
  lines.push(...namedTargets.map((t) => importLine(readerHookOf(t), `./${namesFileOf(t)}`)));
  if (owner.imports.owners.length > 0)
    lines.push(importLine(owner.imports.owners.join(", "), "./owners.tsx"));
  if (e.import === true) lines.push(importLine(`use${e.entity}Import`, `./${kebab(e.entity)}.import.tsx`));
  if (edit) lines.push(importLine("Converter", "../fields.ts", "type"));
  return lines.join("\n");
}

function importHook(names: Names): string {
  const e = names.definition;
  const key = `${names.moduleKey}.${names.camel}`;
  // A department-owned entity names its department in the rows, as in the request of a create.
  const owner = ownerFieldOf(e);
  const fields = owner === undefined ? e.fields : [...e.fields, owner];
  const options = (field: FieldDefinition): string | undefined =>
    field.values?.map((v) => `{ value: "${v}", label: t("${valueKey(key, field, v)}") }`).join(", ");
  const tokens = new Map<string, string>([
    [
      "@@HOOK_IMPORTS@@",
      [
        importLine("useAppClient", "../../client-context.tsx"),
        importLine("operations", "../../generated/schema.d.ts", "type"),
      ].join("\n"),
    ],
    ["@@IMPORT_COLUMNS@@", fields.map((f) => importColumn(e, f, key, options(f))).join("\n")],
    ["@@KEY_NAME@@", e.importKey === undefined ? "" : `      keyName: "${e.importKey}",`],
  ]);
  return fill(resource("import.tsx"), names, tokens);
}

function importTest(names: Names, targets: Map<string, Target>): string {
  const e = names.definition;
  const permissions = [
    ...["Read", "Create", "Import"].map((p) => `"@Module@.@Plural@.${p}"`),
    ...distinctTargets(targets)
      .filter((t) => t.plural !== undefined && t.entity !== e.entity)
      .sort(byEntity)
      .map((t) => `"${t.permission}"`),
  ];
  const tokens = new Map<string, string>([
    [
      "@@FAKE_CLIENT_IMPORT@@",
      targets.size === 0 && e.owner === undefined ? "fakeClient" : "fakeClient as fakeClientOf",
    ],
    ["@@IMPORT_PERMISSIONS@@", `[${permissions.join(", ")}]`],
    ["@@PICKER_ANSWERS@@", pickerAnswers(targets, e)],
  ]);
  return fill(resource("import-test.tsx"), names, tokens);
}

function picker(target: Target, module: string): string {
  if (target.lookup === true) return withNames(lookupPickerText(target), target, module);
  const text = pickerText(target, module);
  return target.plural === undefined ? text : withNames(text, target, module);
}

/** The hook that gives an export to Excel the names of a target's records (`useTicketNamesReader`). */
const readerHookOf = (target: Target): string => `${target.namesHook}Reader`;

/** The file of that hook (`ticket-names.ts`). It is not in the picker's file, so that the picker an application already has stays the same text and another entity can refer to its record. */
const namesFileOf = (target: Target): string => `${kebab(target.entity)}-names.ts`;

/** The variable that holds a target's names reader on a page (`ticketNamesReader`). */
const readerOf = (target: Target): string => `${namesOf(target)}Reader`;

/** Version 2: how an export reads the names of a target's records. */
/** What a hook that names a target's records needs beside the code of the name: by a short id, `t` for the entity's word. */
function naming(
  target: Target,
  module: string,
): {
  readonly import: string;
  readonly hook: string;
  readonly dep: string;
  readonly name: (record: string) => string;
} {
  const short = target.display === "id";
  return {
    import: short ? '\nimport { useT } from "@eolent/shell";' : "",
    hook: short ? "\n  const t = useT();" : "",
    dep: short ? ", t" : "",
    name: (record) => nameCode(module, target.entity, target.display, record),
  };
}

function namesReaderText(target: Target, module: string): string {
  const by = naming(target, module);
  const many = humanize(target.plural ?? target.entity).toLowerCase();
  const permission = target.permission;
  const whole = target.whole === true;
  return withoutUnusedTextOf(`// How an export to Excel reads the names of ${many}, for the lists of this module that hold their ids. Generated by \`eolent entity add --ui\`; it is ordinary code, so edit it.
import { useMemo } from "react";
import { usePermission } from "@eolent/core/react";${whole ? "" : '\nimport { byIds, takesIds } from "@eolent/shell/data";'}${by.import}
import type { NamesReader } from "@eolent/shell/data";
${importLine("useAppClient", "../../client-context.tsx")}
${whole ? "" : `${importLine("lists", "../../generated/lists.ts")}\n`}${importLine("textOf", "../fields.ts")}

/** ${whole ? "One read per record" : `Many names in one call where the list of ${many} takes \`filter[id]\`, else one by one`}. Undefined without ${permission}: the file then has the ids, as the list does. */
export function ${readerHookOf(target)}(): NamesReader | undefined {
  const client = useAppClient();
  const allowed = usePermission("${permission}");${by.hook}
  return useMemo(() => {
    if (!allowed) return undefined;
    const one = async (id: string, signal: AbortSignal) => {
      const record = await client.get("/api/v1/${target.apiPath}/{${target.idParam}}", { path: { ${target.idParam}: id }, signal });
      return ${by.name("record")};
    };
${
  whole
    ? "    return { one };\n"
    : `    const many = async (ids: readonly string[], signal: AbortSignal) => {
      const page = await client.get("/api/v1/${target.apiPath}", { query: { limit: ids.length }, ...byIds(ids), signal });
      return new Map(page.items.map((record) => [record.id, ${by.name("record")}] as const));
    };
    return { one, many: takesIds(lists["/api/v1/${target.apiPath}"]) ? many : undefined };
`
}  }, [client, allowed${by.dep}]);
}
`);
}

/** Version 2: the picker's file also gives the hook that names the target's records in a list. */
function withNames(text: string, target: Target, module: string): string {
  const by = naming(target, module);
  const imports = text.replace(
    /^(import \{ (?:EntityPicker|FormField, Select) \} from "@eolent\/(?:shell\/forms|ui)";)$/m,
    '$1\nimport { usePermission } from "@eolent/core/react";\nimport { useNamesById } from "@eolent/shell/data";',
  );
  // A picker by a short id imports useT already.
  return withoutUnusedTextOf(
    imports +
      `
/** The names of ${humanize(target.plural ?? target.entity).toLowerCase()} for a list that shows which one a row points at: one read per distinct id, kept while the list grows (${target.permission} is needed to read them; without it nothing is read and a row shows the id). */
export function ${target.namesHook}(ids: readonly string[]): (id: string) => string {
  const client = useAppClient();
  const allowed = usePermission("${target.permission}");${by.hook}
  const read = useCallback(
    async (id: string, signal: AbortSignal) => {
      const record = await client.get("/api/v1/${target.apiPath}/{${target.idParam}}", { path: { ${target.idParam}: id }, signal });
      return ${by.name("record")};
    },
    [client${by.dep}],
  );
  return useNamesById(allowed ? ids : [], read);
}
`,
  );
}

/** Version 2: the picker of a lookup, a select of all its rows in their order; a lookup is a short list, one page holds it. */
function lookupPickerText(target: Target): string {
  return `// The picker of a ${humanize(target.entity).toLowerCase()} for the forms of this module that hold its id: a select of all of them, in their order. Generated by \`eolent entity add --ui\`; it is ordinary code, so edit it.
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { FormField, Select } from "@eolent/ui";
${importLine("useAppClient", "../../client-context.tsx")}
${importLine("textOf", "../fields.ts")}

/** A lookup is a short list: one page of the most the API gives holds all of it. */
const all = 200;

/** All the ${humanize(target.plural ?? target.entity).toLowerCase()}, in their order, for the picker and the filter of a list's column; null while they are read. */
export function ${target.optionsHook}(): readonly { readonly id: string; readonly name: string }[] | null {
  const client = useAppClient();
  // Without ${target.permission} nothing is read: the select offers only the empty choice.
  const allowed = usePermission("${target.permission}");
  const [options, setOptions] = useState<readonly { readonly id: string; readonly name: string }[] | null>(null);
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (!allowed) return [];
      const page = await client.get("/api/v1/${target.apiPath}", { query: { limit: all, sort: "sortOrder" }, signal });
      return page.items.map((record) => ({ id: record.id, name: textOf(record.${target.display}) }));
    },
    [client, allowed],
  );
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal).then(setOptions, () => {
      // Without the list the select offers only the empty choice; the backend still judges what is sent.
      if (!controller.signal.aborted) setOptions([]);
    });
    return () => {
      controller.abort();
    };
  }, [load]);
  return options;
}

export function ${target.component}(props: {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
  /** The text of the choice that means "none" (an empty value), or undefined when a choice is required. */
  readonly emptyLabel?: string | undefined;
  readonly error?: string | undefined;
}): ReactNode {
  const options = ${target.optionsHook}();
  const empty = props.emptyLabel !== undefined || props.value === "" || options === null;
  return (
    <FormField htmlFor={props.id} label={props.label} error={props.error} required={props.emptyLabel === undefined}>
      <Select
        id={props.id}
        value={props.value}
        disabled={props.disabled === true || options === null}
        required={props.emptyLabel === undefined}
        aria-invalid={props.error === undefined ? undefined : true}
        aria-describedby={props.error === undefined ? undefined : \`\${props.id}-error\`}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      >
        {empty ? <option value="">{props.emptyLabel ?? ""}</option> : null}
        {(options ?? []).map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </Select>
    </FormField>
  );
}
`;
}

function pickerText(target: Target, module: string): string {
  const by = naming(target, module);
  // The list shows the entity's word before a short id, and the search takes the id only: the word is left out of what was typed.
  const query =
    target.display === "id"
      ? `\n      const word = t("${oneKeyOf(module, target.entity)}").toLowerCase();\n      const q = query.toLowerCase().startsWith(word) ? query.slice(word.length).trim() : query;`
      : "";
  const q = target.display === "id" ? "q" : "query";
  // In the order of the names, where the list can be sorted by them (a list without it is in the order the API gives).
  const whole = target.whole === true;
  const named = target.display !== "id" && !whole;
  const byName = named
    ? `      const byName = declared["/api/v1/${target.apiPath}"]?.sortable.includes("${target.display}") === true;\n`
    : "";
  const order = named ? `, ...(byName ? { sort: "${target.display}" } : {})` : "";
  return withoutUnusedTextOf(`// The picker of a ${humanize(target.entity).toLowerCase()} for the forms of this module that hold its id. Generated by \`eolent entity add --ui\`; it is ordinary code, so edit it.
import { useCallback${whole ? ", useRef" : ""} } from "react";
import type { ReactNode } from "react";
import { EntityPicker } from "@eolent/shell/forms";${by.import}
${importLine("useAppClient", "../../client-context.tsx")}${named ? `\n${importLine("lists", "../../generated/lists.ts")}` : ""}
${importLine("textOf", "../fields.ts")}

/** How many matches the picker asks for: more are said to be there, and typing more of the name narrows them. */
const matches = 25;
${
  named
    ? `
/** What each list can be sorted by: a list that says neither a sort nor a filter is not among them. */
const declared: Readonly<Record<string, { readonly sortable: readonly string[] } | undefined>> = lists;
`
    : ""
}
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
  const client = useAppClient();${by.hook}${
    whole
      ? `
  // The names of the last read, kept while the person types.
  const rows = useRef<readonly { readonly id: string; readonly name: string }[]>(null);`
      : ""
  }
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {${query}
${
  whole
    ? `      // The list answers every row at once: what was typed is looked for in the names here. An empty box reads it again.
      if (rows.current === null || ${q} === "") {
        const page = await client.get("/api/v1/${target.apiPath}", { signal });
        rows.current = page.items.map((record) => ({ id: record.id, name: ${by.name("record")} }));
      }
      const wanted = ${q}.trim().toLowerCase();
      const found = rows.current.filter((option) => option.name.toLowerCase().includes(wanted));
      return { options: found.slice(0, matches), more: found.length > matches };`
    : `${byName}      const page = await client.get("/api/v1/${target.apiPath}", { query: { limit: matches, ...(${q} === "" ? {} : { q: ${q} })${order} }, signal });
      return {
        options: page.items.map((record) => ({ id: record.id, name: ${by.name("record")} })),
        // The cursor of the next page says that more match; a list made before cursors went with a search answers a full page without one.
        more: (page.nextCursor ?? null) !== null || (${q} !== "" && page.items.length >= matches),
      };`
}
    },
    [client${by.dep}],
  );
  const read = useCallback(
    async (id: string, signal: AbortSignal) => {
      const record = await client.get("/api/v1/${target.apiPath}/{${target.idParam}}", { path: { ${target.idParam}: id }, signal });
      return { id: record.id, name: ${by.name("record")} };
    },
    [client${by.dep}],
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
`);
}

/** The label of each fixed value: its words (`InProgress` is "In progress"). */
const valueLabels = (key: string, fields: readonly FieldDefinition[]): [string, string][] =>
  fields.flatMap((f) => (f.values ?? []).map((v): [string, string] => [valueKey(key, f, v), humanize(v)]));

const jsonString = (text: string): string => '"' + text.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';

/** What the question before a removal says of a soft-deleted entity (`<module>.<entity>.remove.detail`): the record can be restored for a time and Undo is offered. */
export function softRemoveDetail(words: string): { readonly en: string; readonly cs: string } {
  return {
    en: `The ${words} is hidden from the lists and can be restored for a limited time. Undo is offered to a person who may restore it.`,
    cs: "Záznam zmizí ze seznamů a po omezenou dobu ho lze obnovit. Kdo ho smí obnovit, dostane volbu Zpět.",
  };
}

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
  const ones: [string, string][] = [
    // Also for a key that is a reference: the section under the record it refers to names its rows by their short ids.
    ...(e.display === "id" || (e.display !== undefined && displayOf(e).reference !== undefined)
      ? [[`${key}.one`, humanize(e.entity)] as [string, string]]
      : []),
    ...[
      ...new Set(
        Object.values(e.references)
          .filter((r) => r.display === "id" && r.entity !== e.entity)
          .map((r) => r.entity),
      ),
    ].map((entity): [string, string] => [oneKeyOf(e.module, entity), humanize(entity)]),
  ];
  en.push(...ones);
  en.push(...e.fields.map((f): [string, string] => [`${key}.field.${f.name}`, fieldLabel(f, e.fields)]));
  const ownerLabel = e.owner === undefined ? undefined : ownerLabels(e.owner);
  if (ownerLabel !== undefined) en.push([`${key}.field.${ownerLabel.name}`, ownerLabel.en]);
  en.push(...valueLabels(key, e.fields));
  en.push(...(e.groups ?? []).map((g): [string, string] => [`${key}.group.${g.name}`, g.title.en]));
  if (e.fields.some((f) => f.values !== undefined && hasEmptyChoice(f)))
    en.push([`${key}.noValue`, "Not set"]);
  const ofLines = lineMessages(names);
  en.push(...ofLines.en);
  const references = e.fields.filter((f) => f.reference !== undefined);
  // A lookup is picked from a select of all its rows: nothing to search, no first matches.
  const searched = references.filter((f) => e.references[f.name]?.lookup !== true);
  for (const reference of searched) {
    const words = humanize(reference.reference ?? "").toLowerCase();
    en.push([
      `${key}.find.${reference.name}`,
      `Find ${"aeiou".includes(words.charAt(0)) ? "an" : "a"} ${words}`,
    ]);
  }
  if (searched.length > 0)
    en.push([`${key}.pickMore`, "Only the first matches are shown: type more to narrow the list."]);
  if (references.some((f) => !f.required)) en.push([`${key}.pickNone`, "None"]);
  en.push(
    [`${key}.cancel`, "Cancel"],
    [`${key}.more`, "Load more"],
    [`${key}.yes`, "Yes"],
    [`${key}.no`, "No"],
  );
  const cancelAt = (): number => en.findIndex(([k]) => k === `${key}.cancel`);
  if (e.create) en.splice(cancelAt(), 0, [`${key}.create`, "Create"]);
  if (e.delete) {
    en.push(
      [`${key}.remove`, "Remove"],
      [`${key}.remove.title`, `Remove this ${names.words}?`],
      [
        `${key}.remove.detail`,
        e.softDelete === true
          ? softRemoveDetail(names.words).en
          : "It is deleted for good and cannot be brought back.",
      ],
      [`${key}.remove.confirm`, "Remove " + names.words],
      [`${key}.removed`, "Removed"],
    );
  }
  // The words of this entity itself have no translation anywhere: they are kept together, in English, for a person to write. A guess would be a wrong word that looks finished.
  const toTranslate: [string, string][] = [
    [`${key}.title`, title],
    [`${key}.menu`, title],
  ];
  toTranslate.push(
    ...e.fields.map((f): [string, string] => [`${key}.field.${f.name}`, fieldLabel(f, e.fields)]),
  );
  toTranslate.push(...valueLabels(key, e.fields));
  toTranslate.push(
    ...(e.groups ?? [])
      .filter((g) => g.title.cs === undefined)
      .map((g): [string, string] => [`${key}.group.${g.name}`, g.title.en]),
  );
  toTranslate.push(...ones);
  const cs: [string, string][] = (e.groups ?? []).flatMap((g): [string, string][] =>
    g.title.cs === undefined ? [] : [[`${key}.group.${g.name}`, g.title.cs]],
  );
  toTranslate.push(...ofLines.words);
  cs.push(...ofLines.cs);
  // The owner's label is translated already: it is the kit's word, not one of this entity's.
  if (ownerLabel !== undefined) cs.push([`${key}.field.${ownerLabel.name}`, ownerLabel.cs]);
  if (e.fields.some((f) => f.values !== undefined && hasEmptyChoice(f)))
    cs.push([`${key}.noValue`, "Nezadáno"]);
  cs.push([`${key}.none`, "Zatím tu nic není."]);
  cs.push(...searched.map((f): [string, string] => [`${key}.find.${f.name}`, "Najít záznam"]));
  if (searched.length > 0)
    cs.push([`${key}.pickMore`, "Zobrazí se jen první shody: pište dál a seznam se zúží."]);
  if (references.some((f) => !f.required)) cs.push([`${key}.pickNone`, "Žádný"]);
  if (e.create) cs.push([`${key}.new`, "Nový záznam"], [`${key}.create`, "Vytvořit"]);
  cs.push(
    [`${key}.cancel`, "Zrušit"],
    [`${key}.more`, "Načíst další"],
    [`${key}.yes`, "Ano"],
    [`${key}.no`, "Ne"],
  );
  if (e.delete) {
    cs.push(
      [`${key}.remove`, "Odstranit"],
      [`${key}.remove.title`, "Odstranit tento záznam?"],
      [
        `${key}.remove.detail`,
        e.softDelete === true ? softRemoveDetail(names.words).cs : "Odstraní se natrvalo a nelze to vrátit.",
      ],
      [`${key}.remove.confirm`, "Odstranit záznam"],
      [`${key}.removed`, "Odstraněno"],
    );
  }
  const block = (items: [string, string][], indent = "    "): string =>
    items.map(([k, text]) => `${indent}"${k}": ${jsonString(text)},`).join("\n");
  return `// The texts of the ${e.entity} screens, by culture. Every key starts with the module's name (\`${names.moduleKey}.\`). The backend's own localization resources are applied over these; add a culture by adding a block.
// The Czech words that are still to be written, all of them in this one list: each stands in English until you write it here. The rest of the Czech texts is Czech.
const toTranslate = {
${block(toTranslate, "  ")}
} as const;

export const ${names.camel}Messages = {
  en: {
${block(en)}
  },
  cs: {
    ...toTranslate,
${block(cs)}
  },
} as const;
`;
}

/**
 * A page's test reads a field by its label, and the grid beside the form has a checkbox of the same label in its columns menu (and a filter in its header): the lookups are cut to what is outside the table and that menu.
 */
function scopedToFields(text: string): string {
  const waits = text.includes("await screen.findByLabelText(");
  let result = text
    .replaceAll("await screen.findByLabelText(", "await findField(")
    .replaceAll("screen.getByLabelText(", "fieldOf(");
  if (result === text) return text;
  const helpers = [
    "/** The field of a form or of the open record with this label: the grid's columns menu has a checkbox of the same name. */",
    "const fieldOf = (label: RegExp): HTMLElement => {",
    '  const found = screen.getAllByLabelText(label).find((element) => element.closest("table, details") === null);',
    "  if (found === undefined) throw new Error(`no field ${String(label)}`);",
    "  return found;",
    "};",
    ...(waits
      ? ["const findField = (label: RegExp): Promise<HTMLElement> => waitFor(() => fieldOf(label));"]
      : []),
  ].join("\n");
  if (waits && !/import \{[^}]*\bwaitFor\b[^}]*\} from "@testing-library\/react";/.test(result)) {
    result = result.replace(
      ' screen } from "@testing-library/react";',
      ' screen, waitFor } from "@testing-library/react";',
    );
  }
  return result.replace("stubDialogs();\n", `stubDialogs();\n\n${helpers}\n`);
}

/** The caller of a test who is a known person: the access of the page with the id of their own user record, which a person-owned entity's Mine choice needs. */
const personTestImports = `import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";

function pageAs(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[], userId: string) {
  render(
    <Providers client={client} permissions={permissions} messages={@modulekey@Messages.en}>
      <AccessProvider access={createAccess({ tenantId: "00000000-0000-0000-0000-000000000000", permissions: [...permissions], features: {}, userId })}>
        <@Entity@Page />
      </AccessProvider>
    </Providers>,
  );
}`;

/** The id of the sample record every picker's fake answers with. */
export const targetId = "11111111-1111-4111-8111-111111111111";
export const targetName = (target: Target): string =>
  target.display === "id" ? shortSample(target.entity, targetId) : `Sample ${target.display}`;

/** The record a picker's fake answers with. */
export const targetRecord = (target: Target): string =>
  target.display === "id"
    ? `{ id: "${targetId}" }`
    : `{ id: "${targetId}", ${target.display}: "${targetName(target)}" }`;

function pickerAnswers(targets: Map<string, Target>, e: EntityDefinition): string {
  const owner = e.owner;
  if (targets.size === 0 && owner === undefined) return "";
  const lines = [
    "",
    "/** The answers of the pickers of this page: what they search and read by id. */",
    "const pickerAnswers = {",
  ];
  for (const target of distinctTargets(targets).sort(byEntity)) {
    const record = targetRecord(target);
    lines.push(`  "GET /api/v1/${target.apiPath}": list([${record}]),`);
    lines.push(`  "GET /api/v1/${target.apiPath}/{${target.idParam}}": () => (${record}),`);
  }
  if (owner?.rule === "department") {
    lines.push(
      '  "GET /api/v1/me/departments": () => ({',
      `    items: [{ id: "${ownDepartmentId}", name: "Sample department" }],`,
      "  }),",
    );
  } else if (owner?.rule === "person") {
    lines.push(
      '  "GET /api/v1/users/{userId}": () => ({',
      `    id: "${ownerUserId}",`,
      '    email: "owner@example.com",',
      '    displayName: "Sample Owner",',
      "  }),",
    );
  }
  lines.push("};");
  lines.push(
    "const fakeClient = (answers: Parameters<typeof fakeClientOf>[0]) => fakeClientOf({ ...pickerAnswers, ...answers });",
  );
  return lines.join("\n");
}

/** The steps of a test that pick the sample record: a lookup's select once its rows are there, else a search and a match. */
export function pickStep(target: Target, label: string): string {
  if (target.lookup === true) {
    return (
      `    await waitFor(() => {\n      expect(screen.getByLabelText(/${label}/).textContent).toContain("${targetName(target)}");\n    });\n` +
      `    fireEvent.change(screen.getByLabelText(/${label}/), { target: { value: "${targetId}" } });\n`
    );
  }
  return (
    `    fireEvent.change(await screen.findByLabelText(/${label}/), { target: { value: "Sample" } });\n` +
    `    fireEvent.click(await screen.findByRole("option", { name: "${targetName(target)}" }));\n`
  );
}

/** A word the tests type, cut to what the field holds: a longer one is refused before it is sent. */
const fitted = (field: FieldDefinition, word: string): string => word.slice(0, lengthOf(field));

export function typedSample(field: FieldDefinition): string {
  if (field.values !== undefined) return field.default ?? field.values[0] ?? "";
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
    case "json":
      // No quotes: the text goes into a string literal of the test.
      return "{}";
    default:
      if (field.name.toLowerCase() === "email")
        // The shortest text the form's e-mail rule takes has five characters: a shorter field holds no address at all.
        return ["sample@example.com", "a@b.co"].find((mail) => mail.length <= lengthOf(field)) ?? "a@b.c";
      return "x".repeat(Math.min(6, Math.max(1, lengthOf(field))));
  }
}

export function jsonSample(field: FieldDefinition): string {
  if (field.values !== undefined) return `"${field.values[0] ?? ""}"`;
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
    case "json":
      return '{ colour: "red" }';
    case "date":
      return '"2026-01-31"';
    case "datetime":
      return '"2026-01-31T12:00:00Z"';
    default:
      return `"${targetId}"`;
  }
}

/** Version 2: for each entity a list names, its name as a link for a person who may read it, and no read and the id for one who may not. */
function referenceTests(names: Names, targets: Map<string, Target>): string {
  const e = names.definition;
  const lines: string[] = [];
  // Without the first column: where that is a reference, its link goes to the row itself.
  for (const t of namedTargetsOf(targets, shownOf(e).slice(1))) {
    if (t.entity === e.entity || !t.linked) continue;
    const words = humanize(t.entity).toLowerCase();
    const read = `"${t.permission}"`;
    lines.push(
      "",
      `  it("shows the ${words} of a row by its name, as a link to its page", async () => {`,
      `    const { client } = fakeClient({ "GET /api/v1/@plural@": list([@entity@]) });`,
      "    page(client, readAndCreate);",
      "    await waitFor(() => {",
      `      const links = screen.getAllByRole("link").filter((l) => l.getAttribute("href") === "/${kebab(t.plural ?? "")}/${targetId}");`,
      "      expect(links.length).toBeGreaterThan(0);",
      `      expect(links.every((l) => l.textContent === "${targetName(t)}")).toBe(true);`,
      "    });",
      "  });",
      "",
      `  it("shows the ${words} of the open record by its name, as a link to its page", async () => {`,
      "    const { client } = fakeClient({",
      '      "GET /api/v1/@plural@": list([@entity@]),',
      '      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,',
      "    });",
      "    page(client, readAndCreate);",
      `    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));`,
      `    const record = await screen.findByRole("region", { name: "@DisplayValue@" });`,
      `    const link = [...record.querySelectorAll("a")].find((a) => a.getAttribute("href") === "/${kebab(t.plural ?? "")}/${targetId}");`,
      `    expect(link?.textContent).toBe("${targetName(t)}");`,
      "  });",
      "",
      `  it("reads no ${words} for a person who may not read them, and shows the id", async () => {`,
      `    const { client, calls } = fakeClient({ "GET /api/v1/@plural@": list([@entity@]) });`,
      `    page(client, readAndCreate.filter((p) => p !== ${read}));`,
      // Every reference of the sample row holds the same id, so the id may show in more than one cell.
      `    expect((await screen.findAllByText("${targetId}")).length).toBeGreaterThan(0);`,
      `    expect(calls.filter((c) => c.path === "/api/v1/${t.apiPath}/{${t.idParam}}")).toHaveLength(0);`,
      "  });",
    );
  }
  return lines.join("\n");
}

/** The field the tests of a create and of a change type into: the one that names a row when it is text, else the first other that takes typed text, if any. */
function typedFieldOf(e: EntityDefinition): FieldDefinition | undefined {
  if (e.display === undefined) {
    // A field of fixed values names the rows when there is no other text: a change needs a second value.
    const display = displayOf(e);
    return display.values?.length === 1 ? undefined : display;
  }
  return formFieldsOf(e.fields).find(
    (f) =>
      f.reference === undefined &&
      f.type !== "bool" &&
      f.type !== "json" &&
      f.values === undefined &&
      f.name !== "departmentId",
  );
}

/** What the tests type into that field, and what they expect of it: a refused create, a second try, and a change. */
function typedTokens(e: EntityDefinition): [string, string][] {
  const typed = typedFieldOf(e);
  // The field the refusal of the backend is about.
  const refused = typed ?? formFieldsOf(e.fields)[0];
  const tokens: [string, string][] = [
    ["@@REFUSED@@", refused?.name ?? ""],
    ["@@REFUSED_LABEL@@", refused === undefined ? "" : fieldLabel(refused, e.fields)],
  ];
  if (typed === undefined) return [...tokens, ["@@RETYPE@@", ""]];
  // Free text is typed as words; a fixed value is picked, and changed to one the sample row does not hold.
  const text = e.display === undefined && typed.values === undefined;
  const again = text ? fitted(typed, "Hello") : typedSample(typed);
  // The change must not be what the sample row holds, else nothing is sent.
  const other: Partial<Record<FieldDefinition["type"], string>> = {
    decimal: "13.5",
    date: "2026-02-01",
    datetime: "2026-02-01T12:00",
    guid: "22222222-2222-4222-8222-222222222222",
  };
  const changed = text
    ? fitted(typed, "Edited")
    : (typed.values?.find((value) => value !== typed.values?.[0]) ?? other[typed.type] ?? typedSample(typed));
  const sent =
    typed.type === "int" || typed.type === "long" || typed.type === "decimal"
      ? changed
      : typed.type === "datetime"
        ? `new Date("${changed}").toISOString()`
        : `"${changed}"`;
  const pattern = labelPattern(typed, e.fields);
  return [
    ...tokens,
    [
      "@@RETYPE@@",
      `    fireEvent.change(screen.getByLabelText(/${pattern}/), { target: { value: "${again}" } });\n`,
    ],
    ["@@TYPED@@", typed.name],
    ["@@TYPED_PATTERN@@", pattern],
    ["@@ANSWERED@@", e.display === undefined ? ` ${typed.name}: "${changed}",` : ""],
    ["@@CHANGED@@", changed],
    ["@@SENT@@", sent],
  ];
}

function test(names: Names, targets: Map<string, Target>): string {
  const e = names.definition;
  const typed = typedFieldOf(e);
  const record = [
    '  id: "r1",',
    ...e.fields.map((f) => `  ${f.name}: ${jsonSample(f)},`),
    ...(e.owner === undefined
      ? []
      : [
          e.owner.rule === "person"
            ? `  ownerUserId: "${ownerUserId}",`
            : `  departmentId: "${ownDepartmentId}",`,
        ]),
    ...lineSample(e),
    '  version: "v1",',
    ...(e.createdAt === false
      ? []
      : ['  createdAt: "2026-11-26T10:00:00Z",', '  updatedAt: "2026-11-26T10:00:00Z",']),
  ];
  const writable = formFieldsOf(e.fields);
  const number = writable.find((f) => f.type === "int" || f.type === "long");
  const filled = writable.filter(
    (f) => f.name !== typed?.name && ((f.required && f.type !== "bool") || f === number),
  );
  let fillStep = "";
  for (const f of filled) {
    const target = targets.get(f.name);
    if (target !== undefined) {
      fillStep += pickStep(target, labelPattern(f, e.fields));
    } else {
      fillStep += `    fireEvent.change(await screen.findByLabelText(/${labelPattern(f, e.fields)}/), { target: { value: "${typedSample(f)}" } });\n`;
    }
  }
  const requiredField = writable.find((f) => f.required && f.type !== "bool");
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
  const allTargets = new Map([...targets, ...lineTargetsOf(e)]);
  const headSteps =
    fillStep +
    (typed === undefined
      ? ""
      : `    fireEvent.change(screen.getByLabelText(/${labelPattern(typed, e.fields)}/), { target: { value: "${e.display === undefined && typed.values === undefined ? fitted(typed, "First") : typedSample(typed)}" } });\n`) +
    // The caller's one department is chosen once their departments are read: a click before that sends nothing.
    (e.owner?.rule === "department"
      ? `    await waitFor(() => {\n      expect((screen.getByLabelText(/^Department$/) as HTMLSelectElement).value).toBe("${ownDepartmentId}");\n    });\n`
      : "");
  const permissions = ["Read", e.create ? "Create" : undefined, e.update ? "Update" : undefined].filter(
    (p) => p !== undefined,
  );
  const tokens = new Map<string, string>([
    ["@@SAMPLE_RECORD@@", record.join("\n")],
    ["@@CLIENT_STEP@@", clientStep],
    ["@@FILL_STEP@@", headSteps],
    [
      "@@NUMBER_ASSERT@@",
      (number === undefined ? "" : `    expect(first.body.${number.name}).toBe(4);\n`) +
        filled
          .filter((f) => targets.has(f.name))
          .map((f) => `    expect(first.body.${f.name}).toBe("${targetId}");\n`)
          .join("") +
        (e.owner?.rule === "department"
          ? `    expect(first.body.departmentId).toBe("${ownDepartmentId}");\n`
          : "") +
        (e.owner?.rule === "person" ? '    expect("ownerUserId" in first.body).toBe(false);\n' : ""),
    ],
    [
      "@@FAKE_CLIENT_IMPORT@@",
      allTargets.size === 0 && e.owner === undefined ? "fakeClient" : "fakeClient as fakeClientOf",
    ],
    ["@@PICKER_ANSWERS@@", pickerAnswers(allTargets, e)],
    ["@@OWNER_TEST_IMPORTS@@", e.owner?.rule === "person" ? personTestImports : ""],
    ["@@REMOVE_TESTS@@", removeTests],
    ["@@SOFT_TESTS@@", e.softDelete === true ? softTests : ""],
    ["@@SOFT_TEST_IMPORTS@@", e.softDelete === true ? softTestImports(e.create) : ""],
    [
      "@@TEST_IMPORT@@",
      e.create || e.update || e.delete || e.history === true || e.owner !== undefined || e.search === true
        ? 'import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";'
        : referenceTests(names, targets) !== ""
          ? 'import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";'
          : 'import { cleanup, render, screen } from "@testing-library/react";',
    ],
    [
      "@@PERMISSIONS@@",
      "[" +
        [
          ...permissions.map((p) => `"@Module@.@Plural@.${p}"`),
          // The pickers read the records they offer, which needs their Read permission.
          ...distinctTargets(allTargets)
            .filter((t) => t.plural !== undefined && t.entity !== e.entity)
            .sort(byEntity)
            .map((t) => `"${t.permission}"`),
        ].join(", ") +
        "]",
    ],
    ["@@SEARCH_TEST@@", e.search === true ? searchTest : ""],
    [
      "@@REFERENCE_TESTS@@",
      referenceTests(names, targets) +
        ownerTests(e) +
        lineTests(names, headSteps) +
        historyTests(names) +
        bulkTests(names),
    ],
    ...typedTokens(e),
  ]);
  const written = scopedToFields(fill(resource("test.tsx"), names, tokens));
  // A JSON value is read in a read-only box (the kit's `CodeBlock`): what a reader must not get is a box that takes text.
  const result = e.fields.some((f) => f.type === "json")
    ? written.replace(
        'querySelector("input, select, textarea")',
        () => 'querySelector("input, select, textarea:not([readonly])")',
      )
    : written;
  return bulkTests(names) === "" ? result : withWithin(result);
}

/** The test of the search box of a list that has one: what is typed goes to the list as `q`. */
const searchTest = `

  it("searches the list for what is typed in the search box", async () => {
    const { client, calls } = fakeClient({ "GET /api/v1/@plural@": list([@entity@]) });
    page(client, readAndCreate);
    fireEvent.change(await screen.findByRole("textbox", { name: "Search" }), { target: { value: "sample" } });
    await waitFor(() => {
      expect(calls.some((call) => (call.options?.query as { q?: string } | undefined)?.q === "sample")).toBe(true);
    });
  });`;

/** The tokens whose line goes away when they are empty. */
const lineTokens = new Set([
  "@@NAMES_BEFORE@@",
  "@@NAMES_AFTER@@",
  "@@EXPORT_NAMES@@",
  "@@IMPORT_HOOK@@",
  "@@IMPORT_ROWS@@",
  "@@BULK_HOOKS@@",
  "@@BULK@@",
  "@@DATE_HOOK@@",
  "@@CREATED_COLUMN@@",
  "@@EXTERNAL_LIST@@",
  "@@EXTERNAL_RECORD@@",
  "@@KEY_NAME@@",
  "@@SECTION_IMPORTS@@",
  "@@RELATED@@",
  "@@FILES_PERMISSIONS@@",
  "@@NEW_FILES_STATE@@",
  "@@NEW_FILES_SEND@@",
  "@@NEW_FILES_FIELD@@",
  "@@DETAIL_T@@",
  "@@READS@@",
  "@@SPEC_READS@@",
  "@@PICKER_ANSWERS@@",
  "@@OWNER_SPEC_HOOKS@@",
  "@@OWNER_LIST_HOOKS@@",
  "@@OWNER_TOOLBAR@@",
  "@@OWNER_DETAIL_HOOKS@@",
  "@@SOFT_LIST_HOOKS@@",
  "@@SOFT_COLUMNS@@",
  "@@SOFT_DETAIL_HOOKS@@",
  "@@OWNER_TEST_IMPORTS@@",
  "@@SOFT_TEST_IMPORTS@@",
  "@@SOFT_TESTS@@",
]);

const keeps = (block: string, e: EntityDefinition): boolean =>
  block === "Create"
    ? e.create
    : block === "Update"
      ? e.update
      : block === "Edit"
        ? e.create || e.update
        : block === "Delete"
          ? e.delete
          : block === "Retype"
            ? e.update && typedFieldOf(e) !== undefined
            : !e.update;

/** What a sample row is called in the tests, and what another one is. */
export function sampleName(e: EntityDefinition, id: string, word = "Sample"): string {
  const display = displayOf(e);
  if (display.name === "id") return shortSample(e.entity, id);
  // A free text holds the word and its name; a fixed value and a key hold what the sample record holds.
  if (e.display === undefined && (display.values === undefined || word !== "Sample"))
    return `${word} ${display.name}`;
  // A key that names the row: a number or a guid, as the sample record holds it.
  return word === "Sample" ? jsonSample(display).replace(/"/g, "") : otherKey(display);
}

const otherKey = (key: FieldDefinition): string =>
  key.type === "guid" ? "22222222-2222-4222-8222-222222222222" : "99";

/** The property that tells a second sample row from the first, in its literal (nothing where the id does). */
function otherProperty(e: EntityDefinition): string {
  const display = displayOf(e);
  if (display.name === "id") return "";
  if (e.display === undefined) return ` ${display.name}: "Other row",`;
  return ` ${display.name}: ${display.type === "guid" ? `"${otherKey(display)}"` : otherKey(display)},`;
}

function fill(template: string, names: Names, tokens: Map<string, string>): string {
  const e = names.definition;
  // A block between @CreateBegin@ and @CreateEnd@ (and Update, Edit, Delete, NoUpdate) stays only for an entity that has that operation.
  let text = template.replace(
    /^@(Create|Update|Edit|Delete|NoUpdate|Retype)Begin@\n([\s\S]*?)^@\1End@\n/gm,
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
    ["@DisplayValue@", display === undefined ? "" : sampleName(e, "r1")],
    ["@OtherName@", display === undefined ? "" : otherProperty(e)],
    [
      "@OtherValue@",
      display === undefined ? "" : e.display === undefined ? "Other row" : sampleName(e, "r2", "Other"),
    ],
    ["@display@", display?.name ?? ""],
  ];
  for (const [from, to] of replacements) text = text.split(from).join(to);
  return text;
}
