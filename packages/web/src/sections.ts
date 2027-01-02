// The children sections of definition version 2: under the detail of a record, the records of another entity of the
// module that refer to it (the comments of a ticket), with a form that adds one to it and Remove where that entity has
// a delete. Each section is its own file (`<parent>-<children>.tsx`) with its test, placed in the parent's page at the
// marker of a page of version 2; a page without the marker (written before, or edited) gets the lines to add by hand.
import { displayOf, listed } from "./definition.ts";
import type { EntityDefinition, FieldDefinition } from "./definition.ts";
import {
  byEntity,
  converter,
  defaultsOf,
  distinctTargets,
  humanize,
  importLine,
  insertBefore,
  jsonSample,
  kebab,
  labelPattern,
  isScaled,
  namesOf,
  ordinal,
  pickStep,
  plainCell,
  relatedMarker,
  sectionImportsMarker,
  sectionsMarker,
  spec,
  targetsOf,
  typedSample,
  sampleName,
  shortSample,
  entityLabel,
  inSentence,
  shownOf,
  writesNumber,
  nameCode,
  targetRecord,
  targetName,
  targetLabel,
  withoutUnusedTextOf,
  formFieldsOf,
} from "./screens.ts";
import type { Target } from "./screens.ts";

/** How many fields the section's list shows as columns. */
const columns = 4;

/** One section: the entity that refers (`child`) through `field` to the entity whose detail shows it (`parent`). */
export interface ChildSection {
  readonly parent: EntityDefinition;
  readonly child: EntityDefinition;
  readonly field: FieldDefinition;
}

const camelOf = (name: string): string => name.charAt(0).toLowerCase() + name.slice(1);
const pascalOf = (wire: string): string => wire.charAt(0).toUpperCase() + wire.slice(1);

/**
 * The sections of the module's other definitions that `definition` takes part in, as parent or as child. Only version 2
 * on both sides: the child's list filter by the reference and the parent's markers come with it.
 */
export function sectionsOf(
  definition: EntityDefinition,
  module: readonly EntityDefinition[],
): ChildSection[] {
  const all = [definition, ...module.filter((d) => d.entity !== definition.entity)];
  const v2 = all.filter((d) => d.definitionVersion === 2 && d.module === definition.module);
  const sections: ChildSection[] = [];
  for (const child of v2) {
    // The section is the child's list filtered by the parent: none where the list takes no filters.
    if (child.listFilters === false) continue;
    for (const field of child.fields) {
      const referred = v2.find((d) => d.entity === field.reference);
      // A lookup (a category) is named by many records: its page lists none of them.
      if (referred === undefined || referred.entity === child.entity || referred.lookup === true) continue;
      // The referred entity, and those whose records are records of it under the same id.
      const parents = [
        referred,
        ...v2.filter((d) => d !== referred && d.sameRecordAs?.includes(referred.entity) === true),
      ];
      for (const parent of parents) {
        if (parent.entity === child.entity) continue;
        if (parent.entity !== definition.entity && child.entity !== definition.entity) continue;
        sections.push({ parent, child, field });
      }
    }
  }
  return sections;
}

/** The names of a section: its file and component, and the prop that holds the parent's id. */
export function sectionNames(section: ChildSection): {
  readonly file: string;
  readonly component: string;
  readonly prop: string;
} {
  const { parent, child, field } = section;
  // A child that refers to the parent twice (an author and a reviewer, or the record and one that is the same record) gets one section per field, named after it.
  const ofParent = [parent.entity, ...(parent.sameRecordAs ?? [])];
  const twice =
    child.fields.filter((f) => f.reference !== undefined && ofParent.includes(f.reference)).length > 1;
  const byField = twice ? pascalOf(field.name.replace(/Id$/, "")) : "";
  return {
    file: `${kebab(parent.entity)}-${kebab(child.plural)}${twice ? "-" + kebab(byField) : ""}.tsx`,
    component: `${parent.entity}${child.plural}${twice ? "By" + byField : ""}`,
    prop: camelOf(parent.entity) + "Id",
  };
}

/** The lines that place the section in the parent's page: the import above one marker, the related part that shows the component above the other (`element` is the component alone, for a page written before the detail was a `RecordSection`). */
export function sectionLines(section: ChildSection): {
  readonly importLine: string;
  readonly element: string;
  readonly related: string;
} {
  const { file, component, prop } = sectionNames(section);
  const parent = camelOf(section.parent.entity);
  const element = `<${component} ${prop}={${parent}.id} />`;
  const permission = `${section.child.module}.${section.child.plural}.Read`;
  return {
    importLine: importLine(component, `./${file}`),
    element,
    // The component is a section of its own, so the part has no title.
    related: `{ id: "${file.replace(/\.tsx$/, "")}", permission: "${permission}", render: (${parent}) => ${element} },`,
  };
}

/** Places the section in the text of the parent's page; throws when a marker is missing (a page of version 1, or edited). */
export function registerSection(page: string, section: ChildSection): string {
  const lines = sectionLines(section);
  return insertBefore(
    page.includes(relatedMarker)
      ? insertBefore(page, relatedMarker, lines.related)
      : insertBefore(page, sectionsMarker, lines.element),
    sectionImportsMarker,
    lines.importLine,
  );
}

/** What names a row of a section: the child's `display`, but its short id where that is the reference itself (a key that is the parent would read the same in every row). */
const rowNameOf = (child: EntityDefinition, field: FieldDefinition): string => {
  const { name } = displayOf(child);
  return name === field.name ? "id" : name;
};

/**
 * The cell that names a row, with the link to the row. A row that the record `lead` refers to names is, for a person who
 * may read that one, its name with a link to it and beside it the link to the row under the entity's word.
 */
function rowNameCell(
  child: EntityDefinition,
  rowName: string,
  lead: FieldDefinition | undefined,
  targets: ReadonlyMap<string, Target>,
): string[] {
  const camel = camelOf(child.entity);
  const own = nameCode(child.module, child.entity, rowName, camel);
  const target = lead === undefined ? undefined : targets.get(lead.name);
  const open = `                  <RecordLink base="/${kebab(child.plural)}" id={${camel}.id} variant="ghost" size="sm">`;
  const close = "                  </RecordLink>";
  if (lead === undefined || target?.plural === undefined) {
    return [
      "                <TableCell>",
      open,
      `                    {${own}}`,
      close,
      "                </TableCell>",
    ];
  }
  const id = `textOf(${camel}.${lead.name})`;
  const permission = `${target.readModule}.${target.plural}.Read`;
  const word = `t("${child.module.toLowerCase()}.${camel}.one")`;
  return [
    "                <TableCell>",
    `                  {${id} === "" ? null : (`,
    `                    <Allowed permission="${permission}">`,
    `                      <RecordLink base="/${kebab(target.plural)}" id={${id}}>`,
    `                        {${namesOf(target)}(${id})}`,
    '                      </RecordLink>{" "}',
    "                    </Allowed>",
    "                  )}",
    open,
    `                    {${id} === "" ? (`,
    `                      ${own}`,
    "                    ) : (",
    `                      <Allowed permission="${permission}" fallback={${own}}>`,
    `                        {${word}}`,
    "                      </Allowed>",
    "                    )}",
    close,
    "                </TableCell>",
  ];
}

/** The section's file and its test, as paths relative to the module's folder. */
export function sectionFiles(section: ChildSection): { readonly path: string; readonly text: string }[] {
  const { file } = sectionNames(section);
  return [
    { path: file, text: sectionText(section) },
    { path: file.replace(/\.tsx$/, ".test.tsx"), text: sectionTest(section) },
  ];
}

/** The fields of a section's table after the one that names the row. */
function shownOthersOf(
  section: ChildSection,
  targets: ReadonlyMap<string, Target>,
): readonly FieldDefinition[] {
  const { child, field } = section;
  const display = displayOf(child);
  // A reference shown by a name (the product of a line) says more of a row than its other fields, so it comes first.
  const others = child.fields.filter((f) => f.name !== display.name && f !== field && listed(f));
  const readable = (f: FieldDefinition): boolean => {
    const target = targets.get(f.name);
    return target?.plural !== undefined && target.display !== "id";
  };
  // The columns of the child's own list, where its definition says them: what is worth seeing of a row was chosen there.
  return child.columns === undefined
    ? [...others.filter(readable), ...others.filter((f) => !readable(f))].slice(0, columns - 1)
    : shownOf(child).filter((f) => f.name !== display.name && f !== field);
}

/** The reference that names a row which only a short code would name (a line without a text): one whose record has a name. */
const leadOf = (
  rowName: string,
  shown: readonly FieldDefinition[],
  targets: ReadonlyMap<string, Target>,
): FieldDefinition | undefined =>
  rowName === "id"
    ? shown.find((f) => {
        const target = targets.get(f.name);
        return target?.plural !== undefined && target.display !== "id";
      })
    : undefined;

function sectionText(section: ChildSection): string {
  const { parent, child, field } = section;
  const { component, prop } = sectionNames(section);
  const moduleKey = child.module.toLowerCase();
  const camel = camelOf(child.entity);
  const key = `${moduleKey}.${camel}`;
  const rowName = rowNameOf(child, field);
  // The other references of the child keep their pickers in the form and their names in the list.
  const targets = new Map([...targetsOf(child)].filter(([name]) => name !== field.name));
  const shownOthers = shownOthersOf(section, targets);
  const named = distinctTargets(
    new Map(
      [...targets].filter(([name, t]) => t.plural !== undefined && shownOthers.some((f) => f.name === name)),
    ),
  ).sort(byEntity);
  const formFields = formFieldsOf(child.fields).filter((f) => f !== field);
  const plainFields = formFields.filter((f) => !targets.has(f.name));
  const create = child.create;
  const remove = child.delete;
  const used = new Set<string>(["textOf"]);
  if (create) {
    used.add("createBodyOf");
    for (const f of formFields) used.add(converter(f));
  }

  const shell = ["ProblemAlert", "RecordLink"];
  if (remove) shell.push("useAsk");
  const moments = shownOthers.some((f) => f.type === "datetime");
  if (moments) shell.push("useDateTime");
  shell.push("useT");
  const ui = [
    ...(child.create || child.delete ? ["Button"] : []),
    "EmptyState",
    "LoadMore",
    "Section",
    "Spinner",
    "Stack",
    "Table",
    "TableBody",
    "TableCell",
    "TableHead",
    "TableHeader",
    "TableRow",
  ];
  const lines: string[] = [
    `// The ${humanize(child.plural).toLowerCase()} of ${article(parent.entity)}, under its detail on the ${parent.entity} page: the ${humanize(child.plural).toLowerCase()} whose ${humanize(pascalOf(field.name)).toLowerCase()} is the open ${humanize(parent.entity).toLowerCase()}${create ? ", a form that adds one to it" : ""}${remove ? " and Remove" : ""}. Generated by \`eolent entity add --ui\`; it is ordinary code, so edit it.`,
  ];
  if (create) lines.push('import { useState } from "react";');
  lines.push('import type { ReactNode } from "react";');
  if (remove) lines.push('import { ifMatch } from "@eolent/api-client";');
  // The removal of a soft-deleted child offers Undo to a person who may restore.
  const restores = remove && child.softDelete === true;
  lines.push(`import { ${restores ? "Allowed, usePermission" : "Allowed"} } from "@eolent/core/react";`);
  lines.push(`import { ${shell.join(", ")} } from "@eolent/shell";`);
  const written = shownOthers.some(writesNumber) ? ["RecordValue"] : [];
  if (!create && written.length > 0) lines.push('import { RecordValue } from "@eolent/shell/forms";');
  if (create) {
    const forms = [
      "Fields",
      ...written,
      ...(formFields.some((f) => f.type === "json") ? ["jsonOrNull"] : []),
      "useValidation",
    ];
    lines.push(`import { ${forms.join(", ")} } from "@eolent/shell/forms";`);
    lines.push('import type { FieldSpec, Values } from "@eolent/shell/forms";');
  }
  lines.push(
    create || remove
      ? 'import { useChange, useList } from "@eolent/shell/data";'
      : 'import { useList } from "@eolent/shell/data";',
  );
  lines.push("import {\n" + ui.map((n) => `  ${n},`).join("\n") + '\n} from "@eolent/ui";');
  lines.push(importLine("useAppClient", "../../client-context.tsx"));
  if (child.create || child.delete)
    lines.push(importLine("operations", "../../generated/schema.d.ts", "type"));
  lines.push(
    importLine(
      [...used]
        .filter((name) => name !== "jsonOrNull")
        .sort(ordinal)
        .join(", "),
      "../fields.ts",
    ),
  );
  const pickerImports = new Map<string, string[]>();
  for (const t of distinctTargets(targets)) {
    const names = [
      ...(create && formFields.some((f) => targets.get(f.name)?.entity === t.entity) ? [t.component] : []),
      ...(named.some((n) => n.entity === t.entity) ? [t.namesHook] : []),
    ];
    if (names.length > 0) pickerImports.set(t.pickerFile, names);
  }
  for (const [path, names] of [...pickerImports].sort(([a], [b]) => ordinal(a, b)))
    lines.push(importLine(names.join(", "), `./${path}`));
  if (create) lines.push(importLine("Converter", "../fields.ts", "type"));
  lines.push("");
  lines.push(
    // What the removal needs, which an item of the list has too: it lacks the long texts of the whole record.
    `type ${child.entity}Record = Pick<\n  operations["${child.operationPrefix}Get"]["responses"][200]["content"]["application/json"],\n  "id" | "version"\n>;`,
  );
  if (create) {
    lines.push(
      `type CreateBody = operations["${child.operationPrefix}Create"]["requestBody"]["content"]["application/json"];`,
      "",
      `/** How the text of each field of the form becomes the value of the request body; the ${humanize(parent.entity).toLowerCase()} is the open one. */`,
      "const converters = {",
      ...formFields.map((f) => `  ${f.name}: ${converter(f)},`),
      "} satisfies Record<string, Converter>;",
      "",
      `function use${component}Specs(): readonly FieldSpec[] {`,
      ...(plainFields.length === 0 ? [] : ["  const t = useT();"]),
      "  return [",
      ...plainFields.map((f) => "    " + spec(f, key)),
      "  ];",
      "}",
    );
  }
  if (remove)
    lines.push(
      "",
      `/** The permission that shows Remove: the one that gates the DELETE operation (${child.module}.${child.plural}.${child.deletePermission}). */`,
      `const removePermission = "${child.module}.${child.plural}.${child.deletePermission}";`,
    );
  const lead = leadOf(rowName, shownOthers, targets);
  const rest = shownOthers.filter((f) => f !== lead);
  const numeric = new Set(shownOthers.filter(isScaled).map((f) => f.name));
  const heads = [lead?.name ?? rowName, ...rest.map((f) => f.name)].map(
    (name) =>
      `              <TableHead${numeric.has(name) ? " numeric" : ""}>{t("${name === "id" ? `${key}.one` : `${key}.field.${name}`}")}</TableHead>`,
  );
  if (remove) heads.push(`              <TableHead>{t("${key}.remove")}</TableHead>`);
  const cells = [
    ...rowNameCell(child, rowName, lead, targets),
    ...rest.map((f) => plainCell(f, `${camel}.${f.name}`, key, targets, "                ")),
  ];
  if (remove)
    cells.push(
      "                <TableCell actions>",
      `                  <${child.entity}Remove ${camel}={${camel}} onRemoved={list.reload} />`,
      "                </TableCell>",
    );
  lines.push(
    "",
    `/** The ${humanize(child.plural).toLowerCase()} of the ${humanize(parent.entity).toLowerCase()} \`${prop}\`, for a person who may read them (nothing is read for anyone else). */`,
    `export function ${component}(props: { readonly ${prop}: string }): ReactNode {`,
    "  return (",
    `    <Allowed permission="${child.module}.${child.plural}.Read">`,
    `      <${component}List ${prop}={props.${prop}} />`,
    "    </Allowed>",
    "  );",
    "}",
    "",
    `function ${component}List(props: { readonly ${prop}: string }): ReactNode {`,
    "  const t = useT();",
    ...(moments ? ["  const dateTime = useDateTime();"] : []),
    "  const client = useAppClient();",
    "  const list = useList(",
    "    (cursor, signal) =>",
    `      client.get("/api/v1/${child.apiPath}", {`,
    "        query: { limit: 25, ...(cursor === undefined ? {} : { cursor }) },",
    `        filter: { ${field.name}: props.${prop} },`,
    "        signal,",
    "      }),",
    `    [client, props.${prop}],`,
    "  );",
    ...named.map((t) => {
      const ids = shownOthers
        .filter((f) => targets.get(f.name)?.entity === t.entity)
        .map((f) => `textOf(${camel}.${f.name})`)
        .join(", ");
      return `  const ${namesOf(t)} = ${t.namesHook}(list.items.flatMap((${camel}) => [${ids}]).filter((id) => id !== ""));`;
    }),
    "  return (",
    `    <Section title={t("${key}.title")} level={3}>`,
    "      <Stack>",
    "        {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}",
    "        {list.items.length === 0 ? null : (",
    `          <Table aria-label={t("${key}.title")}>`,
    "            <TableHeader>",
    "              <TableRow>",
    ...heads.map((h) => "  " + h),
    "              </TableRow>",
    "            </TableHeader>",
    "            <TableBody>",
    `              {list.items.map((${camel}) => (`,
    `                <TableRow key={${camel}.id}>`,
    ...cells.map((c) => c.replace(/^/gm, "  ")),
    "                </TableRow>",
    "              ))}",
    "            </TableBody>",
    "          </Table>",
    "        )}",
    '        {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}',
    "        {!list.loading && list.items.length === 0 && list.problem === undefined ? (",
    `          <EmptyState>{t("${key}.none")}</EmptyState>`,
    "        ) : null}",
    "        <LoadMore",
    "          hasMore={list.hasMore}",
    "          loading={list.loading}",
    "          onMore={list.more}",
    `          label={t("${key}.more")}`,
    '          loadingLabel={t("shell.loading")}',
    "        />",
  );
  if (create)
    lines.push(
      `        <Allowed permission="${child.module}.${child.plural}.Create">`,
      `          <New${child.entity} ${prop}={props.${prop}} onCreated={list.reload} />`,
      "        </Allowed>",
    );
  lines.push("      </Stack>", "    </Section>", "  );", "}");
  if (create) lines.push(...newForm(section, key, plainFields, targets));
  if (remove) lines.push(...removeButton(child, key, camel));
  // The type of a record is used by Remove only; without it the alias would be unused.
  const text = lines.join("\n") + "\n";
  return withoutUnusedTextOf(remove ? text : text.replace(/^type \w+Record = Pick<\n[\s\S]*?\n>;\n/m, ""));
}

function newForm(
  section: ChildSection,
  key: string,
  plainFields: readonly FieldDefinition[],
  targets: ReadonlyMap<string, Target>,
): string[] {
  const { child, field } = section;
  const { component, prop } = sectionNames(section);
  const camel = camelOf(child.entity);
  const prefix = `${camelOf(section.parent.entity)}-new-${camel}`;
  const pickers: string[] = [];
  for (const f of formFieldsOf(child.fields)) {
    const t = targets.get(f.name);
    if (t === undefined) continue;
    pickers.push(
      `        <${t.component}`,
      `          id="${prefix}-${f.name}"`,
      `          label={t("${key}.field.${f.name}")}`,
      ...(t.lookup === true
        ? []
        : [
            `          searchLabel={t("${key}.find.${f.name}")}`,
            `          moreLabel={t("${key}.pickMore")}`,
          ]),
      ...(f.required ? [] : [`          emptyLabel={t("${key}.pickNone")}`]),
      `          value={values.${f.name} ?? ""}`,
      `          error={change.fields.${f.name} ?? validation.errors.${f.name}}`,
      "          disabled={change.pending}",
      "          onChange={(id) => {",
      `            setValues((previous) => ({ ...previous, ${f.name}: id }));`,
      `            validation.edit("${f.name}", { ...values, ${f.name}: id });`,
      "          }}",
      "        />",
    );
  }
  const start = `{${defaultsOf(plainFields)}}`;
  return [
    "",
    `/** Adds ${article(child.entity)} to the ${humanize(section.parent.entity).toLowerCase()}: the form of the other fields, with one Idempotency-Key per form. */`,
    `function New${child.entity}(props: { readonly ${prop}: string; readonly onCreated: () => void }): ReactNode {`,
    "  const t = useT();",
    "  const client = useAppClient();",
    `  const specs = use${component}Specs();`,
    "  const change = useChange();",
    "  const validation = useValidation(specs);",
    `  const [values, setValues] = useState<Values>(${start});`,
    "  return (",
    "    <form",
    "      noValidate",
    "      onSubmit={(event) => {",
    "        event.preventDefault();",
    "        if (!validation.check(values)) {",
    "          return;",
    "        }",
    "        void change",
    "          .run(",
    "            (key) =>",
    `              client.post("/api/v1/${child.apiPath}", {`,
    `                body: { ...createBodyOf(values, converters), ${field.name}: props.${prop} } as CreateBody,`,
    '                headers: { "Idempotency-Key": key },',
    "              }),",
    "            { create: true },",
    "          )",
    "          .then((created) => {",
    "            if (created !== undefined) {",
    `              setValues(${start});`,
    "              props.onCreated();",
    "            }",
    "          });",
    "      }}",
    "    >",
    "      <Stack>",
    "        <Fields",
    `          prefix="${prefix}"`,
    "          specs={specs}",
    "          values={values}",
    "          errors={{ ...validation.errors, ...change.fields }}",
    "          disabled={change.pending}",
    "          onChange={(name, value) => {",
    "            setValues((previous) => ({ ...previous, [name]: value }));",
    "            validation.edit(name, { ...values, [name]: value });",
    "          }}",
    "        />",
    ...pickers,
    "        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}",
    '        <Stack direction="horizontal" justify="end">',
    '          <Button type="submit" disabled={change.pending}>',
    `            {t("${key}.new")}`,
    "          </Button>",
    "        </Stack>",
    "      </Stack>",
    "    </form>",
    "  );",
    "}",
  ];
}

function removeButton(child: EntityDefinition, key: string, camel: string): string[] {
  const soft = child.softDelete === true;
  const success = `success: t("${key}.removed")`;
  const options = soft
    ? [
        "                  {",
        `                    ${success},`,
        "                    // The server keeps the record: a person who may restore it can take the removal back.",
        "                    ...(mayRestore",
        "                      ? {",
        "                          undo: {",
        '                            label: t("shell.deleted.undo"),',
        "                            run: () => {",
        "                              void restoring",
        "                                .run(",
        "                                  () =>",
        "                                    client",
        `                                      .post("/api/v1/${child.apiPath}/{${child.idParam}}/actions/restore", {`,
        `                                        path: { ${child.idParam}: props.${camel}.id },`,
        "                                      })",
        "                                      .then(() => true as const),",
        '                                  { success: t("shell.deleted.restored"), failure: "toast" },',
        "                                )",
        "                                .then((done) => {",
        "                                  // A failed restore says so itself; nothing changed.",
        "                                  if (done !== undefined) {",
        "                                    props.onRemoved();",
        "                                  }",
        "                                });",
        "                            },",
        "                          },",
        "                        }",
        "                      : {}),",
        "                  },",
      ]
    : [`                  { ${success} },`];
  return [
    "",
    `/** Removes one ${humanize(child.entity).toLowerCase()} after a question, with the version that was read (If-Match). */`,
    `function ${child.entity}Remove(props: { readonly ${camel}: ${child.entity}Record; readonly onRemoved: () => void }): ReactNode {`,
    "  const t = useT();",
    "  const client = useAppClient();",
    "  const change = useChange();",
    ...(soft
      ? [
          "  const restoring = useChange();",
          `  const mayRestore = usePermission("${child.module}.${child.plural}.Restore");`,
        ]
      : []),
    "  const [ask, asking] = useAsk();",
    "  return (",
    "    <Allowed permission={removePermission}>",
    "      {asking}",
    "      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}",
    "      <Button",
    '        variant="outline"',
    '        size="sm"',
    "        disabled={change.pending}",
    "        onClick={() => {",
    "          ask(",
    "            {",
    `              title: t("${key}.remove.title"),`,
    `              detail: t("${key}.remove.detail"),`,
    `              confirmLabel: t("${key}.remove.confirm"),`,
    `              cancelLabel: t("${key}.cancel"),`,
    "              destructive: true,",
    "            },",
    "            () => {",
    "              void change",
    "                .run(",
    "                  () =>",
    "                    client",
    `                      .delete("/api/v1/${child.apiPath}/{${child.idParam}}", {`,
    `                        path: { ${child.idParam}: props.${camel}.id },`,
    `                        headers: { "If-Match": ifMatch(props.${camel}) },`,
    "                      })",
    "                      .then(() => true as const),",
    ...options,
    "                )",
    "                .then((done) => {",
    "                  if (done !== undefined) {",
    "                    props.onRemoved();",
    "                  }",
    "                });",
    "            },",
    "          );",
    "        }}",
    "      >",
    `        {t("${key}.remove")}`,
    "      </Button>",
    "    </Allowed>",
    "  );",
    "}",
  ];
}

const article = (entity: string): string => {
  const words = humanize(entity).toLowerCase();
  return (/^[aeiou]/i.test(words) ? "an " : "a ") + words;
};

function sectionTest(section: ChildSection): string {
  const { parent, child, field } = section;
  const { file, component, prop } = sectionNames(section);
  const moduleKey = child.module.toLowerCase();
  const camel = camelOf(child.entity);
  const targets = new Map([...targetsOf(child)].filter(([name]) => name !== field.name));
  const rowName =
    rowNameOf(child, field) === "id" ? shortSample(entityLabel(child), "c1") : sampleName(child, "c1");
  // Where the row is named by a referred record, a person who may read that one sees its name.
  const lead = leadOf(rowNameOf(child, field), shownOthersOf(section, targets), targets);
  const leadTarget = lead === undefined ? undefined : targets.get(lead.name);
  const shownToReader =
    leadTarget === undefined
      ? `findByText("${rowName}")`
      : `findAllByRole("link", { name: "${targetName(leadTarget)}" })`;
  const parentId = "22222222-2222-4222-8222-222222222222";
  const record = [
    '  id: "c1",',
    ...child.fields.map((f) =>
      f === field ? `  ${f.name}: "${parentId}",` : `  ${f.name}: ${jsonSample(f)},`,
    ),
    '  version: "v1",',
    ...(child.createdAt === false
      ? []
      : ['  createdAt: "2026-11-26T10:00:00Z",', '  updatedAt: "2026-11-26T10:00:00Z",']),
  ];
  const answers = [`  "GET /api/v1/${child.apiPath}": list([${camel}]),`];
  for (const t of distinctTargets(targets).sort(byEntity)) {
    const sample = targetRecord(t);
    answers.push(`  "GET /api/v1/${t.apiPath}": list([${sample}]),`);
    answers.push(`  "GET /api/v1/${t.apiPath}/{${t.idParam}}": () => (${sample}),`);
  }
  const read = `"${child.module}.${child.plural}.Read"`;
  // The pickers of the form read the records they offer, which needs their Read permission.
  const pickerReads = distinctTargets(targets)
    .filter((t) => t.plural !== undefined)
    .sort(byEntity)
    .map((t) => `"${child.module}.${t.plural ?? ""}.Read"`);
  const parts: string[] = [
    "// @vitest-environment jsdom",
    `import { cleanup, ${child.create ? "fireEvent, " : ""}render, screen${child.create ? ", waitFor" : ""} } from "@testing-library/react";`,
    'import { afterEach, describe, expect, it } from "vitest";',
    importLine("Providers, fakeClient, stubDialogs", "../../test-support.tsx"),
    importLine(component, `./${file}`),
    importLine(`${moduleKey}Messages`, "./index.ts"),
    "",
    "afterEach(cleanup);",
    "stubDialogs();",
    "",
    `const ${camel} = {`,
    ...record,
    "};",
    "const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });",
    `const answers = {`,
    ...answers,
    "};",
    "",
    'function section(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {',
    "  render(",
    `    <Providers client={client} permissions={permissions} messages={${moduleKey}Messages.en}>`,
    `      <${component} ${prop}="${parentId}" />`,
    "    </Providers>,",
    "  );",
    "}",
    "",
    `describe("the ${humanize(child.plural).toLowerCase()} of ${article(parent.entity)}", () => {`,
    `  it("lists the ${humanize(child.plural).toLowerCase()} whose ${humanize(pascalOf(field.name)).toLowerCase()} is the open one", async () => {`,
    "    const { client, calls } = fakeClient(answers);",
    `    section(client, [${read}]);`,
    `    expect(await screen.findByText("${rowName}")).toBeTruthy();`,
    `    const read = calls.find((c) => c.method === "GET" && c.path === "/api/v1/${child.apiPath}")?.options as { filter: Record<string, string> };`,
    `    expect(read.filter).toEqual({ ${field.name}: "${parentId}" });`,
    "  });",
    "",
    ...(lead === undefined || leadTarget?.plural === undefined
      ? []
      : [
          `  it("names a row by its ${inSentence(targetLabel(leadTarget))}, with a link to it and one to the row", async () => {`,
          "    const { client } = fakeClient(answers);",
          `    section(client, [${read}, "${leadTarget.readModule}.${leadTarget.plural}.Read"]);`,
          `    const named = await screen.findAllByRole("link", { name: "${targetName(leadTarget)}" });`,
          `    expect(named.map((link) => link.getAttribute("href"))).toContain("/${kebab(leadTarget.plural)}/" + ${camel}.${lead.name});`,
          `    expect(screen.getByRole("link", { name: "${entityLabel(child)}" }).getAttribute("href")).toBe("/${kebab(child.plural)}/c1");`,
          "  });",
          "",
        ]),
    '  it("shows nothing to a person who may not read them", () => {',
    "    const { client, calls } = fakeClient(answers);",
    "    section(client, []);",
    `    expect(screen.queryByRole("region")).toBeNull();`,
    "    expect(calls).toHaveLength(0);",
    "  });",
  ];
  if (child.create) {
    const formFields = formFieldsOf(child.fields).filter((f) => f !== field);
    const filled = formFields.filter((f) => f.required && f.type !== "bool");
    let fill = "";
    for (const f of filled) {
      const t = targets.get(f.name);
      if (t !== undefined) {
        fill += pickStep(t, labelPattern(f, formFields));
      } else {
        fill += `    fireEvent.change(await screen.findByLabelText(/${labelPattern(f, formFields)}/), { target: { value: "${typedSample(f)}" } });\n`;
      }
    }
    parts.push(
      "",
      `  it("adds ${article(child.entity)} to the open ${humanize(parent.entity).toLowerCase()}", async () => {`,
      "    const { client, calls } = fakeClient({",
      "      ...answers,",
      `      "POST /api/v1/${child.apiPath}": () => ${camel},`,
      "    });",
      `    section(client, [${[read, `"${child.module}.${child.plural}.Create"`, ...pickerReads].join(", ")}]);`,
      `    await screen.${shownToReader};`,
      fill.replace(/\n$/, ""),
      `    fireEvent.click(screen.getByRole("button", { name: "New ${inSentence(entityLabel(child))}" }));`,
      "    await waitFor(() => {",
      '      expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);',
      "    });",
      '    const post = calls.find((c) => c.method === "POST")?.options as { body: Record<string, unknown>; headers: Record<string, string> };',
      `    expect(post.body.${field.name}).toBe("${parentId}");`,
      '    expect(post.headers["Idempotency-Key"]).toBeTruthy();',
      "  });",
    );
  }
  parts.push("});", "");
  return onlyControls(parts.filter((line, i, all) => !(line === "" && all[i - 1] === "")).join("\n"));
}

// A section, its table and a field may have one name (a field labelled like its records): a label is looked up among the controls.
const onlyControls = (test: string): string =>
  test.replace(
    /(ByLabelText\(\/(?:\\.|[^/\\\n])*\/)\)/g,
    '$1, { selector: "input, select, textarea, button" })',
  );
