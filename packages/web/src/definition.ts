// The entity definition: what a backend's command line hands to `eolent-web screens` (one JSON file). The screens depend on
// it and on the backend's OpenAPI description only, never on the backend's language: the API path, the id parameter and the
// operation ids come from the backend, because each stack names them its own way.

/** The types a field can have (the command lines' `--field name:type`). */
export type FieldType =
  "string" | "int" | "long" | "decimal" | "bool" | "date" | "datetime" | "guid" | "json";

export interface FieldDefinition {
  /** The name on the wire (camelCase). */
  readonly name: string;
  /** What the screens call the field, where the words of `name` do not read well (a column of another application). */
  readonly label?: string;
  readonly type: FieldType;
  readonly required: boolean;
  /** The longest text of a string field; of a `json` field, the most characters its value takes without white space. */
  readonly length?: number;
  /** A string field of long text: a textarea, no column of a list, and never what names a row. */
  readonly long?: boolean;
  /** The entity whose id this guid field holds; `references` describes it. */
  readonly reference?: string;
  /** Version 2: the codes a string field takes, a fixed list the code relies on (`Open`, `InProgress`): a select, a label per value. */
  readonly values?: readonly string[];
  /** Version 2: the value a new record starts with; one of `values`. */
  readonly default?: string;
  /** The API answers the value and takes none (a column the server or the other application writes): it is in the list and on the record page, never on a form. */
  readonly readOnly?: boolean;
  /** Version 2, a `decimal` field: its decimal places. The screens write at least two of them (or all, when it has fewer), so 879 of an amount reads 879.00. Left out, a value is written with the places it has. */
  readonly scale?: number;
  /** Version 2, an `int` or `long` field: `false` for a number people use (an order number, a year), which is written without grouping (1238, not 1,238). */
  readonly grouping?: boolean;
}

/** Version 2: fields shown together under a title, on the form and on the record's page. */
export interface GroupDefinition {
  /** camelCase: it is part of the title's message key. */
  readonly name: string;
  /** The title by culture; `en` is what a culture without one shows. */
  readonly title: { readonly en: string; readonly cs?: string };
  /** The wire names of its fields. A field is in one group at most; the fields in none come first. */
  readonly fields: readonly string[];
}

/** An entity a reference field points at, as its picker needs it. */
export interface ReferenceTargetDefinition {
  readonly entity: string;
  /** What the screens call one record of it: the `label` of its own definition. */
  readonly label?: string;
  /** The path of its list under /api/v1 (`tickets`, `work-items`). */
  readonly apiPath: string;
  /** The name of the id in the path of its record (`ticketId`). */
  readonly idParam: string;
  /** The wire name of the field that names a row. */
  readonly display: string;
  /** Version 2: its plural (PascalCase): the address of its page (`/work-items`) and its Read permission. */
  readonly plural?: string;
  /** Version 2: its module (PascalCase) where that is not the module of this entity: its Read permission is `<module>.<plural>.Read`. */
  readonly module?: string;
  /** Version 2: it is a lookup (a short list a tenant manages): its picker is a select of all its rows, by `sortOrder`. */
  readonly lookup?: boolean;
}

/** How an entity's records are owned (hub ADR 0034, `spec/record-access.md`): by a person (the server sets `ownerUserId`) or by a department (the client names `departmentId`). */
export type OwnerRule = "person" | "department";

/** The owner of an entity's records, written by `entity add --owned`. The screens add the owner column, the _Mine_ and _All_ choice and, for a department, its picker; the owner's property is not one of `fields`. */
export interface OwnerDefinition {
  readonly rule: OwnerRule;
  /** The last part of the permission that lifts the rule for reading (`ReadAll`: `<module>.<plural>.ReadAll`). Only a person who holds it sees the _Mine_ and _All_ choice. */
  readonly readAllPermission: string;
  /** The last part of the permission that lifts the rule for writing (`WriteAll`, the default): a person who holds it may name any department and give a record away. */
  readonly writeAllPermission?: string;
}

/** The wire name of the property that holds the owner: `ownerUserId` for a person, `departmentId` for a department. */
export const ownerColumnOf = (rule: OwnerRule): string =>
  rule === "person" ? "ownerUserId" : "departmentId";

/** A property the server computes (`amount` of a line, `total` of the record): the API answers it and takes none. */
export interface ComputedDefinition {
  readonly name: string;
  readonly type: FieldType;
  /** The decimal places of a `decimal` value; 2 when left out. The screens write at least two of them, so a column of amounts is even. */
  readonly scale?: number;
}

/** Version 2: the lines of the entity's records (`eolent entity add --lines-of`), saved together with them: the record is read with `lines`, a create and a change take the whole set. */
export interface LinesDefinition {
  /** The entity of a line (PascalCase, `OrderLine`) and its plural. */
  readonly entity: string;
  readonly plural: string;
  /** The path of the lines' list under /api/v1 (`order-lines`). */
  readonly apiPath: string;
  /** The wire name of the line's property that holds the id of its record (`orderId`); not one of `fields`. */
  readonly parentProperty: string;
  readonly operationPrefix: string;
  /** The fields of a line a person writes. */
  readonly fields: readonly FieldDefinition[];
  /** The targets of the reference fields of a line, by field name. */
  readonly references: Readonly<Record<string, ReferenceTargetDefinition>>;
  /** What the server computes for a line. */
  readonly computed: readonly ComputedDefinition[];
  /** What the server computes for the record from its lines. */
  readonly totals: readonly ComputedDefinition[];
}

export interface EntityDefinition {
  /** Version 2: the lines of a record, saved together with it. */
  readonly lines?: LinesDefinition;
  /** Version 2: the groups of the fields, in the order they are shown. */
  readonly groups?: readonly GroupDefinition[];
  /** 1, or 2 (fixed values and a default on a field, the plural of a reference's target, the children sections). */
  readonly definitionVersion: 1 | 2;
  /** The module's name (PascalCase, `Tracker`). */
  readonly module: string;
  /** The entity (PascalCase, `WorkItem`). */
  readonly entity: string;
  /** Its plural (PascalCase, `WorkItems`): the permissions are `<module>.<plural>.Read` and so on. */
  readonly plural: string;
  /** What the screens call one record, where the words of `entity` do not read well. */
  readonly label?: string;
  /** What the screens call the records together (the title of the list, the menu); where a `label` is given and this is not, the `label` itself is written: no plural is guessed. */
  readonly pluralLabel?: string;
  /** The path of its list under /api/v1, as the backend serves it (`work-items`; `workitems` for an entity an earlier .NET release made). */
  readonly apiPath: string;
  /** The id parameter of its record's path (`workItemId`; `workitemId` for an entity an earlier .NET release made). */
  readonly idParam: string;
  /** The operation ids' prefix (`trackerWorkItems`): `<prefix>Get`, `<prefix>Create`, `<prefix>Update`. */
  readonly operationPrefix: string;
  readonly fields: readonly FieldDefinition[];
  readonly create: boolean;
  readonly update: boolean;
  readonly delete: boolean;
  /** The last part of the delete permission (`Delete`, or `Moderate`). */
  readonly deletePermission: string;
  /** The targets of the reference fields, by field name. */
  readonly references: Readonly<Record<string, ReferenceTargetDefinition>>;
  /**
   * Version 2: a lookup, a short list a tenant manages (a category, a priority): its fields are `code` and `name` (text,
   * required; `name` names a row) and `sortOrder` (a whole number, required, the order of the select that picks one).
   */
  readonly lookup?: boolean;
  /**
   * Only for an entity without a text field: what names a row. The wire name of one of its `fields` (its key), or `id`:
   * the screens then show the entity's label and the last eight characters of the id (a short id).
   */
  readonly display?: string;
  /**
   * Version 2: a delete keeps the record (hub ADR 0039, `eolent entity add --delete` writes it so by default): the screens offer _Undo_ after a removal to a caller who holds `<Module>.<Plural>.Restore`, a _Deleted_ view of the list to
   * a holder of Restore or Purge with _Restore_ and _Purge_ on its rows, and a notice for a deleted record opened by its address. The entity needs a `delete`.
   */
  readonly softDelete?: boolean;
  /**
   * Version 2: the list is searched (`q`) together with its filters, its order and its pages (`eolent entity add` writes it): the screens get the search box. A definition of an entity made before has none, and
   * its screens are as before.
   */
  readonly search?: boolean;
  /** Version 2: the entity's records carry files (`eolent attachments add`): the detail gets a _Files_ part that lists, downloads, adds and removes them. */
  readonly attachments?: boolean;
  /** Version 2: the entity's records have a history (hub `spec/history.md`, `eolent history add`): the detail gets a _History_ part, who changed the record, when and what, for a person who holds `<Module>.<Plural>.ReadHistory`. */
  readonly history?: boolean;
  /**
   * Version 2: several records at once (hub `spec/many-rows.md`, `eolent entity add --bulk`): the list's rows can be chosen, and then deleted (where the entity has a `delete`), restored (with `softDelete`) and changed, by a person who
   * holds the permissions for many. `change` names the fields that one value can be given to in every chosen record: those of the update without unique keys, secrets and lines.
   */
  readonly bulk?: { readonly change?: readonly string[] };
  /**
   * Version 2: the entity's records are owned (`eolent entity add --owned person|department`). Its owner property (`ownerUserId` or `departmentId`) may stay among `fields`, where a backend wrote it before this block existed, or be left out: the screens
   * take it from here either way. A person-owned record shows its owner read-only; a department-owned one gets a department picker in its forms.
   */
  readonly owner?: OwnerDefinition;
  /** Version 2: the entity has the import operation (`POST /api/v1/<plural>/actions/import`, hub spec/import.md): the list gets _Import from Excel_. The entity needs a create. */
  readonly import?: boolean;
  /** Another application writes the same data too (an imported entity, `x-eolent-imported`): the list and the record say that its changes are not shown until they are loaded again. */
  readonly externalChanges?: boolean;
  /** `false` when the records carry no `createdAt` (an imported table without such a column): the list then has no _Created_ column. */
  readonly createdAt?: boolean;
  /**
   * Version 2: the columns of the list after the display field, in their order: wire names of fields and `createdAt`. A list has a filter only on a column it shows.
   * Left out, the list shows the first fields, then _Created_.
   */
  readonly columns?: readonly string[];
  /** `false` when the list operation takes no filters (an imported entity): no section of these records is put under a record they refer to, which would have to filter the list. */
  readonly listFilters?: boolean;
  /** Version 2: `false` leaves the entity out of the menu: a table that others share and that people reach through them (the people under customers and suppliers). Its page and its address stay. */
  readonly menu?: boolean;
  /**
   * Version 2: other entities of the module whose records include these, under the same id (an imported record that is also in an entity over its first table alone: a sales order and the sale it is).
   * The sections of the entities that refer to one of them are put under this entity's record too.
   */
  readonly sameRecordAs?: readonly string[];
  /** With `import`: the wire name of the field that tells records apart, whose existing rows the import skips. Left out for an entity without a key: sending a file again then creates its rows again. */
  readonly importKey?: string;
}

const types: readonly FieldType[] = [
  "string",
  "int",
  "long",
  "decimal",
  "bool",
  "date",
  "datetime",
  "guid",
  "json",
];
const pascal = /^[A-Z][A-Za-z0-9]*$/;
const camel = /^[a-z][A-Za-z0-9]*$/;
// The names go into TypeScript string literals and URLs as they are, so each has a shape with nothing to escape.
const shapes: Readonly<Record<string, readonly [RegExp, string]>> = {
  apiPath: [/^[a-z0-9]+(-[a-z0-9]+)*$/, "lower-case words joined by hyphens"],
  idParam: [camel, "a camelCase name"],
  operationPrefix: [camel, "a camelCase name"],
  deletePermission: [pascal, "a PascalCase name"],
  display: [camel, "a camelCase name"],
};
const shaped = (value: unknown, key: string): boolean => {
  const shape = shapes[key];
  return typeof value === "string" && (shape === undefined || shape[0].test(value));
};

/** The `query` of the call that loads a page of a list: with what the person searches for, when the list takes it. */
export function listQuery(definition: EntityDefinition): string {
  return definition.search === true
    ? "{ ...pageParameters(query, 25), ...(query.q === undefined ? {} : { q: query.q }) }"
    : "pageParameters(query, 25)";
}

/** Whether a list can have a column of the field: neither long text nor a JSON field, which the items of a list do not carry. */
export const listed = (field: FieldDefinition): boolean => field.long !== true && field.type !== "json";

/** The field that names a row: `name` of a lookup; otherwise the first required text field, else the first text field; a field of fixed values (a status) only when there is no other, long text never. */
export function displayOf(definition: EntityDefinition): FieldDefinition {
  if (definition.display !== undefined) {
    if (definition.display === "id") return { name: "id", type: "guid", required: true };
    const key = definition.fields.find((f) => f.name === definition.display);
    if (key === undefined)
      throw new Error(`${definition.entity}: display ${definition.display} is not a field`);
    return key;
  }
  const named = definition.lookup === true ? definition.fields.find((f) => f.name === "name") : undefined;
  if (named !== undefined) return named;
  const strings = definition.fields.filter((f) => f.type === "string" && f.long !== true);
  const free = strings.filter((f) => f.values === undefined);
  const text = free.length > 0 ? free : strings;
  const display = text.find((f) => f.required) ?? text[0];
  if (display === undefined) {
    const hint = definition.fields.some((f) => f.long === true)
      ? ' (long text never does): give "display", "id" for a short id or the wire name of its key'
      : "";
    throw new Error(`${definition.entity} has no text field to name its rows${hint}`);
  }
  return display;
}

/** The checks of a list of fields: the record's own, and those of its lines (`where` starts the message). Answers their names. */
function checkFields(
  list: unknown,
  v2: boolean,
  problem: (message: string) => never,
  where: string,
): Set<unknown> {
  if (!Array.isArray(list) || list.length === 0) problem(`${where}fields must be a non-empty list`);
  const names = new Set<unknown>();
  for (const field of list as unknown[]) {
    if (typeof field !== "object" || field === null) problem("each field must be an object");
    const f = field as Record<string, unknown>;
    if (names.has(f.name)) problem(`the field ${String(f.name)} is given twice`);
    names.add(f.name);
    if (typeof f.name !== "string" || !camel.test(f.name)) problem("a field's name must be camelCase");
    if (!types.includes(f.type as FieldType))
      problem(`the type of ${f.name} is not one of ${types.join(", ")}`);
    if (typeof f.required !== "boolean") problem(`required of ${f.name} must be true or false`);
    if (f.readOnly !== undefined && typeof f.readOnly !== "boolean")
      problem(`readOnly of ${f.name} must be true or false`);
    // The length goes into the generated code (maxLength, the form's checks): a whole number, as the schema says.
    if (f.length !== undefined && !(Number.isInteger(f.length) && (f.length as number) >= 1))
      problem(`the length of ${f.name} must be a whole number of 1 or more`);
    if (
      f.long !== undefined &&
      (typeof f.long !== "boolean" || f.type !== "string" || f.values !== undefined)
    )
      problem(`long is true or false, of a string field without values (${f.name})`);
    if (f.reference !== undefined && (typeof f.reference !== "string" || !pascal.test(f.reference)))
      problem(`the reference of ${f.name} must be a PascalCase name`);
    if ((f.values !== undefined || f.default !== undefined) && !v2)
      problem(`values and default of ${f.name} need definitionVersion 2`);
    if (f.values !== undefined) {
      // The codes go into message keys and TypeScript string literals as they are.
      if (f.type !== "string") problem(`only a string field takes values (${f.name})`);
      if (!Array.isArray(f.values) || f.values.length === 0)
        problem(`values of ${f.name} must be a non-empty list`);
      const codes = f.values as unknown[];
      if (codes.some((code) => typeof code !== "string" || !pascal.test(code)))
        problem(`each value of ${f.name} must be a PascalCase code`);
      if (new Set(codes).size !== codes.length) problem(`a value of ${f.name} is given twice`);
      const longest = Math.max(...codes.map((code) => String(code).length));
      if (typeof f.length === "number" && longest > f.length)
        problem(`a value of ${f.name} is longer than its length`);
    }
    if (f.scale !== undefined) {
      if (!v2) problem(`the scale of ${f.name} needs definitionVersion 2`);
      if (
        f.type !== "decimal" ||
        !Number.isInteger(f.scale) ||
        (f.scale as number) < 0 ||
        (f.scale as number) > 28
      )
        problem(`the scale of ${f.name} must be 0 to 28, on a decimal only`);
    }
    if (f.grouping !== undefined) {
      if (!v2) problem(`grouping of ${f.name} needs definitionVersion 2`);
      if ((f.type !== "int" && f.type !== "long") || typeof f.grouping !== "boolean")
        problem(`grouping of ${f.name} is true or false, of an int or long only`);
    }
    if (f.label !== undefined && !isLabel(f.label)) problem(`the label of ${f.name} must be ${labelShape}`);
    if (f.default !== undefined && !(Array.isArray(f.values) && (f.values as unknown[]).includes(f.default)))
      problem(`the default of ${f.name} must be one of its values`);
  }
  return names;
}

// A label goes into messages and into the text of generated tests: one line, and nothing that ends a string or a template.
const isLabel = (value: unknown): boolean =>
  typeof value === "string" && value.trim() === value && /^[^"'`\\<>{}$\p{Cc}]{1,60}$/u.test(value);
const labelShape = "one line of at most 60 characters, without quotes, backslashes, braces, $ or < >";

/** The checks of the targets of reference fields, the record's own and those of its lines. */
function checkTargets(
  references: unknown,
  v2: boolean,
  problem: (message: string) => never,
  where: string,
): void {
  if (typeof references !== "object" || references === null)
    problem(`${where}references must be an object (empty when no field refers)`);
  for (const [name, target] of Object.entries(references as Record<string, unknown>)) {
    const t = (typeof target === "object" && target !== null ? target : {}) as Record<string, unknown>;
    if (typeof t.entity !== "string" || !pascal.test(t.entity))
      problem(`the entity of references.${name} must be a PascalCase name`);
    if (t.label !== undefined && !isLabel(t.label))
      problem(`the label of references.${name} must be ${labelShape}`);
    for (const key of ["apiPath", "idParam", "display"]) {
      if (!shaped(t[key], key))
        problem(`${key} of references.${name} must be ${shapes[key]?.[1] ?? "a text"}`);
    }
    if (v2 ? typeof t.plural !== "string" || !pascal.test(t.plural) : t.plural !== undefined)
      problem(
        v2
          ? `the plural of references.${name} must be a PascalCase name`
          : `the plural of references.${name} needs definitionVersion 2`,
      );
    // It goes into permission names in the generated code.
    if (t.module !== undefined && (typeof t.module !== "string" || !pascal.test(t.module) || !v2))
      problem(
        v2
          ? `the module of references.${name} must be a PascalCase name`
          : `the module of references.${name} needs definitionVersion 2`,
      );
    if (t.lookup !== undefined && (typeof t.lookup !== "boolean" || !v2))
      problem(
        v2
          ? `lookup of references.${name} must be true or false`
          : `lookup of references.${name} needs definitionVersion 2`,
      );
  }
}

// The screens name the records of one entity once, so the references to it may not disagree.
function checkSameLabels(
  targets: readonly ReferenceTargetDefinition[],
  problem: (message: string) => never,
): void {
  const labels = new Map<string, string | undefined>();
  for (const { module, entity, label } of targets) {
    const referred = `${module ?? ""}.${entity}`;
    if (labels.has(referred) && labels.get(referred) !== label)
      problem(`the label of one reference to ${entity} differs from that of another`);
    labels.set(referred, label);
  }
}

/** A target no field refers to is a typo in a field's name, not something to ignore; a field must have its target described. */
function checkReferred(
  fields: readonly FieldDefinition[],
  references: Readonly<Record<string, ReferenceTargetDefinition>>,
  problem: (message: string) => never,
): void {
  for (const name of Object.keys(references)) {
    if (fields.find((f) => f.name === name)?.reference === undefined)
      problem(`references.${name} names no field that has a reference`);
  }
  for (const field of fields.filter((f) => f.reference !== undefined)) {
    if (references[field.name] === undefined)
      problem(`${field.name} refers to ${String(field.reference)}, which references does not describe`);
  }
}

/** The checks of `lines`; the names of the record's fields keep the totals apart from them. */
function checkLines(
  lines: unknown,
  recordNames: ReadonlySet<unknown>,
  v2: boolean,
  problem: (message: string) => never,
): void {
  if (!v2) problem("lines need definitionVersion 2");
  if (typeof lines !== "object" || lines === null) problem("lines must be an object");
  const l = lines as Record<string, unknown>;
  const known = [
    "entity",
    "plural",
    "apiPath",
    "parentProperty",
    "operationPrefix",
    "fields",
    "references",
    "computed",
    "totals",
  ];
  if (Object.keys(l).some((key) => !known.includes(key))) problem("lines has a property it does not know");
  for (const key of ["entity", "plural"]) {
    if (typeof l[key] !== "string" || !pascal.test(l[key])) problem(`lines.${key} must be a PascalCase name`);
  }
  for (const key of ["apiPath", "operationPrefix"]) {
    if (!shaped(l[key], key)) problem(`lines.${key} must be ${shapes[key]?.[1] ?? "a text"}`);
  }
  if (typeof l.parentProperty !== "string" || !camel.test(l.parentProperty))
    problem("lines.parentProperty must be a camelCase name");
  const names = checkFields(l.fields, v2, problem, "lines.");
  checkTargets(l.references, v2, problem, "lines.");
  checkReferred(
    l.fields as readonly FieldDefinition[],
    l.references as Readonly<Record<string, ReferenceTargetDefinition>>,
    problem,
  );
  for (const [key, taken] of [
    ["computed", names],
    ["totals", recordNames],
  ] as const) {
    if (!Array.isArray(l[key])) problem(`lines.${key} must be a list`);
    const seen = new Set<unknown>([...taken, "id", "lines"]);
    for (const item of l[key] as unknown[]) {
      const c = (typeof item === "object" && item !== null ? item : {}) as Record<string, unknown>;
      if (typeof c.name !== "string" || !camel.test(c.name))
        problem(`a name in lines.${key} must be camelCase`);
      if (!types.includes(c.type as FieldType))
        problem(`the type of ${c.name} in lines.${key} is not one of ${types.join(", ")}`);
      if (
        c.scale !== undefined &&
        (c.type !== "decimal" ||
          !Number.isInteger(c.scale) ||
          (c.scale as number) < 0 ||
          (c.scale as number) > 28)
      )
        problem(`the scale of ${c.name} in lines.${key} must be 0 to 28, on a decimal only`);
      if (seen.has(c.name)) problem(`${c.name} in lines.${key} is the name of another property`);
      seen.add(c.name);
    }
  }
}

/** Reads and checks a definition; the error names the first problem. */
export function parseDefinition(json: unknown): EntityDefinition {
  const problem = (message: string): never => {
    throw new Error(`the entity definition is not valid: ${message}`);
  };
  if (typeof json !== "object" || json === null) return problem("it is not a JSON object");
  const d = json as Record<string, unknown>;
  if (d.definitionVersion !== 1 && d.definitionVersion !== 2) problem("definitionVersion must be 1 or 2");
  const v2 = d.definitionVersion === 2;
  for (const key of ["module", "entity", "plural"]) {
    if (typeof d[key] !== "string" || !pascal.test(d[key])) problem(`${key} must be a PascalCase name`);
  }
  for (const key of ["apiPath", "idParam", "operationPrefix", "deletePermission"]) {
    if (!shaped(d[key], key)) problem(`${key} must be ${shapes[key]?.[1] ?? "a text"}`);
  }
  for (const key of ["create", "update", "delete"]) {
    if (typeof d[key] !== "boolean") problem(`${key} must be true or false`);
  }
  for (const key of ["label", "pluralLabel"]) {
    if (d[key] !== undefined && !isLabel(d[key])) problem(`${key} must be ${labelShape}`);
  }
  const names = checkFields(d.fields, v2, problem, "");
  if (d.groups !== undefined) {
    if (!v2) problem("groups need definitionVersion 2");
    if (!Array.isArray(d.groups) || d.groups.length === 0) problem("groups must be a non-empty list");
    const titled = new Set<unknown>();
    // The sections of a form are told apart by their titles, so no language may have one title twice.
    const titles = { en: new Set<string>(), cs: new Set<string>() };
    const grouped = new Set<unknown>();
    for (const group of d.groups as unknown[]) {
      const g = (typeof group === "object" && group !== null ? group : {}) as Record<string, unknown>;
      if (typeof g.name !== "string" || !camel.test(g.name)) problem("a group's name must be camelCase");
      if (titled.has(g.name)) problem(`the group ${String(g.name)} is given twice`);
      titled.add(g.name);
      const title = (typeof g.title === "object" && g.title !== null ? g.title : {}) as Record<
        string,
        unknown
      >;
      const text = (value: unknown): boolean => typeof value === "string" && value.trim() !== "";
      if (!text(title.en) || (title.cs !== undefined && !text(title.cs)))
        problem(`the title of the group ${String(g.name)} must be a text in en (and in cs when given)`);
      for (const culture of ["en", "cs"] as const) {
        const shown = String(title[culture] ?? title.en);
        if (titles[culture].has(shown))
          problem(
            `two groups have the title ${JSON.stringify(shown)} (${culture}): put their fields into one group, or give one of them another title`,
          );
        titles[culture].add(shown);
      }
      if (!Array.isArray(g.fields) || g.fields.length === 0)
        problem(`the group ${String(g.name)} must list its fields`);
      for (const field of g.fields as unknown[]) {
        if (!names.has(field)) problem(`the group ${String(g.name)} names no field ${String(field)}`);
        if (grouped.has(field)) problem(`the field ${String(field)} is in two groups`);
        grouped.add(field);
      }
    }
  }
  if (d.lookup !== undefined) {
    if (typeof d.lookup !== "boolean") problem("lookup must be true or false");
    if (!v2) problem("lookup needs definitionVersion 2");
    // The picker of a lookup sorts by sortOrder and shows name; the backends write these three fields.
    const fields = d.fields as Record<string, unknown>[];
    const has = (name: string, types: readonly string[]): boolean =>
      fields.some((f) => f.name === name && types.includes(f.type as string) && f.required === true);
    if (
      d.lookup &&
      !(has("code", ["string"]) && has("name", ["string"]) && has("sortOrder", ["int", "long"]))
    )
      problem("a lookup needs the required fields code and name (string) and sortOrder (int)");
  }
  if (d.search !== undefined) {
    if (typeof d.search !== "boolean") problem("search must be true or false");
    if (!v2) problem("search needs definitionVersion 2");
  }
  if (d.softDelete !== undefined) {
    if (typeof d.softDelete !== "boolean") problem("softDelete must be true or false");
    if (!v2) problem("softDelete needs definitionVersion 2");
    if (d.softDelete && d.delete !== true) problem("softDelete needs an entity with a delete");
  }
  if (d.attachments !== undefined) {
    if (typeof d.attachments !== "boolean") problem("attachments must be true or false");
    if (!v2) problem("attachments needs definitionVersion 2");
  }
  if (d.history !== undefined) {
    if (typeof d.history !== "boolean") problem("history must be true or false");
    if (!v2) problem("history needs definitionVersion 2");
  }
  if (d.bulk !== undefined) {
    if (!v2) problem("bulk needs definitionVersion 2");
    const bulk = (typeof d.bulk === "object" && d.bulk !== null ? d.bulk : {}) as Record<string, unknown>;
    if (typeof d.bulk !== "object" || d.bulk === null || Object.keys(bulk).some((key) => key !== "change"))
      problem("bulk must be an object with at most change");
    const change = bulk.change ?? [];
    const fields = Array.isArray(d.fields) ? (d.fields as Record<string, unknown>[]) : [];
    const names = new Set(fields.map((f) => f.name));
    // One value for many records is no use for a field the update does not have, or for the key an import finds records by.
    const fixed = new Set(fields.filter((f) => f.readOnly === true).map((f) => f.name));
    if (d.importKey !== undefined) fixed.add(d.importKey);
    if (!Array.isArray(change) || change.some((name) => !names.has(name)))
      problem("bulk.change must list names of fields");
    else if (change.some((name) => fixed.has(name)))
      problem("bulk.change must not list a read-only field or the import key");
    else if (change.length > 0 && d.update !== true) problem("bulk.change needs an entity with an update");
    if (d.delete !== true && d.update !== true) problem("bulk needs an entity with a delete or an update");
  }
  if (d.import !== undefined) {
    if (typeof d.import !== "boolean") problem("import must be true or false");
    if (!v2) problem("import needs definitionVersion 2");
    if (d.import && d.create !== true) problem("import needs an entity with a create");
  }
  if (d.createdAt !== undefined && typeof d.createdAt !== "boolean")
    problem("createdAt must be true or false");
  if (d.columns !== undefined) {
    const named = Array.isArray(d.fields) ? (d.fields as { name?: unknown }[]).map((f) => f.name) : [];
    const names = d.columns as unknown[];
    if (
      !Array.isArray(d.columns) ||
      !names.every((name) => name === "createdAt" || named.includes(name)) ||
      new Set(names).size !== names.length
    )
      problem("columns must be a list of field names and createdAt, each once");
    else {
      // A name the list could not show would be dropped without a word.
      const fields = Array.isArray(d.fields) ? (d.fields as FieldDefinition[]) : [];
      const hidden = fields.filter((f) => !listed(f) && names.includes(f.name)).map((f) => f.name);
      if (hidden.length > 0) problem(`columns names ${hidden.join(", ")}: long text and JSON are no columns`);
      if (d.createdAt === false && names.includes("createdAt"))
        problem("columns names createdAt, which records with createdAt false do not carry");
    }
    if (!v2) problem("columns needs definitionVersion 2");
  }
  if (d.sameRecordAs !== undefined) {
    if (
      !Array.isArray(d.sameRecordAs) ||
      !(d.sameRecordAs as unknown[]).every((name) => typeof name === "string" && pascal.test(name))
    )
      problem("sameRecordAs must be a list of PascalCase entity names");
    if (!v2) problem("sameRecordAs needs definitionVersion 2");
  }
  // Only a table of another application lacks the column, and such an entity is not soft-deletable (hub ADR 0039).
  if (d.createdAt === false && d.softDelete === true) problem("softDelete needs records with createdAt");
  if (d.listFilters !== undefined && typeof d.listFilters !== "boolean")
    problem("listFilters must be true or false");
  if (d.menu !== undefined) {
    if (typeof d.menu !== "boolean") problem("menu must be true or false");
    if (!v2) problem("menu needs definitionVersion 2");
  }
  if (d.externalChanges !== undefined && typeof d.externalChanges !== "boolean")
    problem("externalChanges must be true or false");
  if (d.importKey !== undefined) {
    if (d.import !== true) problem("importKey needs import: true");
    if (!(d.fields as Record<string, unknown>[]).some((f) => f.name === d.importKey))
      problem("importKey must be the name of one of the fields");
  }
  if (d.owner !== undefined) {
    if (!v2) problem("owner needs definitionVersion 2");
    const o = (typeof d.owner === "object" && d.owner !== null ? d.owner : {}) as Record<string, unknown>;
    if (o.rule !== "person" && o.rule !== "department") problem("owner.rule must be person or department");
    for (const key of ["readAllPermission", "writeAllPermission"]) {
      if (o[key] !== undefined || key === "readAllPermission") {
        if (typeof o[key] !== "string" || !pascal.test(o[key]))
          problem(`owner.${key} must be a PascalCase name`);
      }
    }
    if (Object.keys(o).some((key) => !["rule", "readAllPermission", "writeAllPermission"].includes(key)))
      problem("owner has a property it does not know");
    // The owner column is the owner's, not a field of the user's: a department is named with a picker, a person's is the server's.
    const column = ownerColumnOf(o.rule as OwnerRule);
    const own = (d.fields as Record<string, unknown>[]).find((f) => f.name === column);
    if (own !== undefined && (own.type !== "guid" || own.reference !== undefined || own.required === true))
      problem(`${column} of an owned entity must be an optional guid without a reference`);
  }
  checkTargets(d.references, v2, problem, "");
  const definition = json as EntityDefinition;
  checkReferred(definition.fields, definition.references, problem);
  if (d.lines !== undefined) checkLines(d.lines, names, v2, problem);
  checkSameLabels(
    [...Object.values(definition.references), ...Object.values(definition.lines?.references ?? {})],
    problem,
  );
  if (d.display !== undefined && !shaped(d.display, "display")) problem("display must be a camelCase name");
  if (
    definition.display !== undefined &&
    definition.fields.some((f) => f.name === definition.display && f.type === "json")
  )
    problem(
      `display names ${definition.display}, a JSON field, which never names a row: name another field, or "id" for a short id`,
    );
  // Long text is never what names a row, whichever way the name is chosen.
  const isLong = (name: string): boolean => definition.fields.some((f) => f.name === name && f.long === true);
  if (definition.display !== undefined && isLong(definition.display))
    problem(
      `display names ${definition.display}, a long text, which never names a row: name a shorter field, or "id" for a short id`,
    );
  for (const name of definition.lookup === true ? ["code", "name"] : []) {
    if (isLong(name))
      problem(`${name} of a lookup names its rows and cannot be a long text: leave out "long"`);
  }
  displayOf(definition);
  return definition;
}
