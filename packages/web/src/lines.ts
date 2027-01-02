// What the screens of an entity with `lines` add to the page, its texts and its tests: the editor of the lines in the form of a
// new record and of an open one, the read view of them, and the preview that asks the server for the amounts. The page
// template stays as it is for every other entity: these pieces are put into it at fixed places.
import type { EntityDefinition, FieldDefinition, LinesDefinition } from "./definition.ts";
import {
  converter,
  defaultsOf,
  fieldLabel,
  formFieldsOf,
  humanize,
  jsonSample,
  labelPattern,
  nameCode,
  readSide,
  spec,
  targetId,
  targetName,
  targetsOf,
  typedSample,
} from "./screens.ts";
import type { Names, Target } from "./screens.ts";

/** The lines as a definition of their own, so that what is written for a record's fields serves the fields of a line. */
function asEntity(e: EntityDefinition, lines: LinesDefinition): EntityDefinition {
  return { ...e, fields: lines.fields, references: lines.references };
}

/** The targets of the references of a line, by the field name after `lines.`, so they stay apart from those of the record. */
export function lineTargetsOf(e: EntityDefinition): Map<string, Target> {
  if (e.lines === undefined) return new Map();
  return new Map([...targetsOf(asEntity(e, e.lines))].map(([field, target]) => [`lines.${field}`, target]));
}

function linesOf(e: EntityDefinition): LinesDefinition {
  if (e.lines === undefined) throw new Error(`${e.entity} has no lines`);
  return e.lines;
}

const keyOfLines = (names: Names): string => `${names.moduleKey}.${names.camel}.line`;

/** The targets a line refers to whose Read permission the person needs (every target of version 2). */
const readable = (targets: ReadonlyMap<string, Target>): Target[] => {
  const seen = new Map<string, Target>();
  for (const target of targets.values()) {
    if (target.plural !== undefined && !seen.has(target.entity)) seen.set(target.entity, target);
  }
  return [...seen.values()].sort((a, b) => (a.entity < b.entity ? -1 : 1));
};

const readsConst = (target: Target): string =>
  `  const reads${target.plural ?? ""} = usePermission("${target.permission}");`;

const computes = (lines: LinesDefinition): boolean => lines.computed.length + lines.totals.length > 0;

/** The shell's names the page of an entity with lines imports. */
export function lineShellImports(e: EntityDefinition): string[] {
  const lines = e.lines;
  if (lines === undefined) return [];
  return [
    "type RecordLines",
    ...(e.create || e.update ? ["type LineDraft"] : []),
    ...(e.create ? ["LinesTable", "submitOnModEnter", "useAsk", "useLines", "useUnsavedChanges"] : []),
  ];
}

/** The converters, the specs of the lines and the call that asks the server what they make: written above the page. */
function declarations(names: Names): string {
  const e = names.definition;
  const lines = linesOf(e);
  const own = asEntity(e, lines);
  const key = `${names.moduleKey}.${names.camel}`;
  const lineKey = keyOfLines(names);
  const targets = targetsOf(own);
  const writable = formFieldsOf(lines.fields);
  const edit = e.create || e.update;
  const out: string[] = [];
  if (edit) {
    out.push(
      "/** How the text of each field of a line becomes the value of the request body. */",
      "const lineConverters = {",
      ...writable.map((f) => `  ${f.name}: ${converter(f)},`),
      "} satisfies Record<string, Converter>;",
      "",
      "/** A line as it is sent: with its id it changes that line, without one it is a new one; a line of the record that is not sent is deleted. */",
      "const lineBody = (line: LineDraft): Record<string, unknown> => ({",
      "  ...(line.id === undefined ? {} : { id: line.id }),",
      "  ...createBodyOf(line.values, lineConverters),",
      "});",
      "",
    );
  }
  if (e.update) {
    out.push(
      "/** How the value of each field of a line is read back into the text of the form. */",
      "const lineKinds = {",
      ...writable.map((f) => `  ${f.name}: "${f.type === "datetime" ? "datetime" : "text"}",`),
      "} as const;",
      "",
    );
  }
  const preview = edit && computes(lines);
  if (preview) {
    out.push(
      "/** What the server says the typed lines make: the amounts and totals, computed there and only there. Nothing is written. */",
      `function use@Entity@Preview() {`,
      "  const client = useAppClient();",
      "  return useCallback(",
      "    (values: Values, lines: readonly LineDraft[], signal: AbortSignal, id?: string) =>",
      '      client.post("/api/v1/@plural@/actions/preview", {',
      "        body: {",
      "          ...createBodyOf(values, converters),",
      "          lines: lines.map(lineBody),",
      "          ...(id === undefined ? {} : { id }),",
      '        } as operations["@operationPrefix@Preview"]["requestBody"]["content"]["application/json"],',
      "        signal,",
      "      }),",
      "    [client],",
      "  );",
      "}",
      "",
    );
  }
  // A field uses it for the link to a record's page only; a target without one has none.
  const reads = readable(targets).filter((t) => t.linked);
  const specs = writable.map(
    (f) => `      ${spec(f, lineKey, readSide(names, f, targets.get(f.name), lineKey))}`,
  );
  const computed = (items: LinesDefinition["computed"], at: string): string[] =>
    items.map((item) => {
      const field: FieldDefinition = { name: item.name, type: item.type, required: false };
      // Amounts are even: at least two decimals, fewer where the scale says so.
      const even = item.type === "decimal" ? `, decimals: ${String(Math.min(item.scale ?? 2, 2))}` : "";
      return `      ${spec(field, at, readSide(names, field, undefined, at) + even)}`;
    });
  out.push(
    `/** The lines of @aentity@, saved together with it: the fields of a line, and what the server computes for a line and for the record. */`,
    `function use@Entity@Lines(): RecordLines<@Entity@Record> {`,
    "  const t = useT();",
    ...reads.map((t) => readsConst(t)),
    ...(preview && e.update ? ["  const ask = use@Entity@Preview();"] : []),
    "  return {",
    `    title: t("${key}.lines"),`,
    "    specs: [",
    ...specs,
    "    ],",
    "    computed: [",
    ...computed(lines.computed, lineKey),
    "    ],",
    "    totals: [",
    ...computed(lines.totals, key),
    "    ],",
    ...(e.update ? ["    valuesOf: (line) => valuesOfRecord(line, lineKinds),"] : []),
    ...(edit ? [`    empty: {${defaultsOf(writable)}},`] : []),
    ...(preview && e.update
      ? ["    preview: (record, values, lines, signal) => ask(values, lines, signal, record.id),"]
      : []),
    "  };",
    "}",
  );
  return out.join("\n");
}

/** Puts `insert` in place of `anchor`, which the template must hold once: a template that changed fails here and not in the generated application. */
function at(template: string, anchor: string, insert: string): string {
  const parts = template.split(anchor);
  if (parts.length !== 2) throw new Error(`the page template has no single place for the lines: ${anchor}`);
  return parts.join(insert);
}

/** The page template and its tokens of an entity with lines. */
export function applyLines(template: string, names: Names): string {
  const e = names.definition;
  const lines = linesOf(e);
  const preview = computes(lines);
  let text = at(
    template,
    "/** The @Plural@ of the tenant: a list,",
    `${declarations(names)}\n\n/** The @Plural@ of the tenant: a list,`,
  );

  // The open record: shown with its lines, and saved with them when they changed.
  text = at(
    text,
    "      fields={use@Entity@Specs()}\n",
    "      fields={use@Entity@Specs()}\n      lines={use@Entity@Lines()}\n",
  );
  text = at(text, "        save: (@entity@, changes) =>\n", "        save: (@entity@, changes, lines) =>\n");
  text = at(
    text,
    `            body: Object.fromEntries(
              Object.entries(changes).map(([name, text]) => [name, converters[name as keyof typeof converters](text ?? "")]),
            ) as PatchBody,`,
    `            body: {
              ...Object.fromEntries(
                Object.entries(changes).map(([name, text]) => [name, converters[name as keyof typeof converters](text ?? "")]),
              ),
              ...(lines === undefined ? {} : { lines: lines.map(lineBody) }),
            } as PatchBody,`,
  );

  // The names of the records the lines refer to are read with the record; they need the same permission as the record's own.
  const headReads = new Set([...targetsOf(e).values()].map((t) => t.entity));
  const extraReads = readable(lineTargetsOf(e)).filter((t) => !headReads.has(t.entity));
  if (extraReads.length > 0) {
    text = at(
      text,
      "@@READS@@\n@@OWNER_DETAIL_HOOKS@@",
      `@@READS@@\n${extraReads.map((t) => readsConst(t)).join("\n")}\n@@OWNER_DETAIL_HOOKS@@`,
    );
  }

  // The form of a new record: a wide dialog that Escape does not close over typed lines, and a Cancel that asks first.
  text = at(
    text,
    "  const [creating, setCreating] = useState(false);\n",
    "  const [creating, setCreating] = useState(false);\n  // True while the form of a new @entityword@ holds input: the dialog is then closed only by its buttons.\n  const [unsaved, setUnsaved] = useState(false);\n",
  );
  text = at(
    text,
    '        title={t("@modulekey@.@entitykey@.new")}\n        onClose={() => {\n          setCreating(false);\n',
    '        title={t("@modulekey@.@entitykey@.new")}\n        wide\n        dismissible={!unsaved}\n        onClose={() => {\n          setCreating(false);\n          setUnsaved(false);\n',
  );
  text = at(
    text,
    "          onCreated={(id) => {\n            setCreating(false);\n",
    "          onDirty={setUnsaved}\n          onCreated={(id) => {\n            setCreating(false);\n            setUnsaved(false);\n",
  );
  text = at(
    text,
    "          onCancel={() => {\n            setCreating(false);\n          }}\n",
    "          onCancel={() => {\n            setCreating(false);\n            setUnsaved(false);\n          }}\n",
  );
  text = at(
    text,
    "function New@Entity@(props: { readonly onCreated: (id: string) => void; readonly onCancel: () => void }): ReactNode {",
    "function New@Entity@(props: {\n  readonly onCreated: (id: string) => void;\n  readonly onCancel: () => void;\n  readonly onDirty: (dirty: boolean) => void;\n}): ReactNode {",
  );
  text = at(
    text,
    "  const [values, setValues] = useState<Values>({@@DEFAULTS@@});\n",
    [
      "  const [values, setValues] = useState<Values>({@@DEFAULTS@@});",
      "  const spec = use@Entity@Lines();",
      "  const lines = useLines(spec);",
      ...(preview ? ["  const preview = use@Entity@Preview();"] : []),
      "  const [ask, asking] = useAsk();",
      "  const [initial] = useState(values);",
      "  // Set by a create that succeeded: the form then holds nothing unsaved, so opening the new record asks nothing.",
      "  const [created, setCreated] = useState<string | undefined>(undefined);",
      "  const dirty = created === undefined && (lines.dirty || Object.keys(values).some((name) => values[name] !== initial[name]));",
      "  useUnsavedChanges(dirty);",
      "  const { onDirty } = props;",
      "  useEffect(() => {",
      "    onDirty(dirty);",
      "  }, [dirty, onDirty]);",
      "  const { onCreated } = props;",
      "  // After the render that dropped the guard against leaving.",
      "  useEffect(() => {",
      "    if (created !== undefined) {",
      "      onCreated(created);",
      "    }",
      "  }, [created, onCreated]);",
      "  const cancel = (): void => {",
      "    if (!dirty) {",
      "      props.onCancel();",
      "      return;",
      "    }",
      "    ask(",
      "      {",
      '        title: t("@modulekey@.@entitykey@.discard.title"),',
      '        detail: t("@modulekey@.@entitykey@.discard.detail"),',
      '        confirmLabel: t("@modulekey@.@entitykey@.discard.confirm"),',
      '        cancelLabel: t("@modulekey@.@entitykey@.cancel"),',
      "        destructive: true,",
      "      },",
      "      props.onCancel,",
      "    );",
      "  };",
      "",
    ].join("\n"),
  );
  text = at(text, "props.onCreated(@entity@.id);", "setCreated(@entity@.id);");
  text = at(
    text,
    "      noValidate\n      onSubmit={(event) => {",
    "      noValidate\n      onKeyDown={submitOnModEnter}\n      onSubmit={(event) => {",
  );
  text = at(
    text,
    "        if (!validation.check(values)) {\n          return;\n        }\n",
    "        const valid = validation.check(values);\n        const sent = lines.check();\n        if (!valid || sent === undefined) {\n          return;\n        }\n",
  );
  text = at(
    text,
    "                body: createBodyOf(values, converters) as CreateBody,\n",
    "                body: { ...createBodyOf(values, converters), lines: sent.map(lineBody) } as CreateBody,\n",
  );
  text = at(
    text,
    "@@NEW_FILES_FIELD@@\n",
    [
      "        <LinesTable",
      "          lines={lines}",
      '          prefix="new-@entitykey@"',
      "          errors={change.fields}",
      "          disabled={change.pending@@NEW_FILES_BUSY@@}",
      "          focusErrors={Object.keys(validation.errors).length === 0}",
      ...(preview
        ? [
            "          head={JSON.stringify(values)}",
            "          preview={(drafts, signal) => preview(values, drafts, signal)}",
          ]
        : []),
      "        />",
      "        {asking}",
      "@@NEW_FILES_FIELD@@",
      "",
    ].join("\n"),
  );
  text = at(
    text,
    '<Button variant="outline" onClick={props.onCancel}>',
    '<Button variant="outline" onClick={cancel}>',
  );
  return text;
}

/** The read of the names of the records the lines refer to, after the record itself (`row`); `lines` is then the record's lines with them. Undefined when no line refers to anything. */
export function lineNames(names: Names): { readonly code: string[]; readonly property: string } | undefined {
  const e = names.definition;
  if (e.lines === undefined) return undefined;
  const targets = targetsOf(asEntity(e, e.lines));
  if (targets.size === 0) return undefined;
  const row = names.camel;
  const code = [
    "        // The names of the records the lines refer to, each read once; one that cannot be read is shown by its id.",
  ];
  for (const [field, target] of targets) {
    const allowed = target.plural === undefined ? "" : ` && reads${target.plural}`;
    code.push(
      `        const ${field}Names = new Map(`,
      "          await Promise.all(",
      `            [...new Set((${row}.lines ?? []).map((line) => textOf(line.${field})))]`,
      `              .filter((id) => id !== ""${allowed})`,
      "              .map(",
      "                async (id) =>",
      "                  [",
      "                    id,",
      `                    await client.get("/api/v1/${target.apiPath}/{${target.idParam}}", { path: { ${target.idParam}: id }, signal }).then(`,
      `                      (found) => ${nameCode(e.module, target.entity, target.display, "found")},`,
      "                      () => undefined,",
      "                    ),",
      "                  ] as const,",
      "              ),",
      "          ),",
      "        );",
    );
  }
  const added = [...targets.keys()].map((f) => `${f}Name: ${f}Names.get(textOf(line.${f}))`).join(", ");
  code.push(`        const lines = (${row}.lines ?? []).map((line) => ({ ...line, ${added} }));`);
  return { code, property: "lines" };
}

/** The texts of the lines, in English and in Czech. `words` are the names the generator cannot translate: they go to the list of words still to be written. */
export function lineMessages(names: Names): {
  readonly en: [string, string][];
  readonly words: [string, string][];
  readonly cs: [string, string][];
} {
  const e = names.definition;
  const lines = e.lines;
  if (lines === undefined) return { en: [], words: [], cs: [] };
  const key = `${names.moduleKey}.${names.camel}`;
  const lineKey = keyOfLines(names);
  const domain: [string, string][] = [
    [`${key}.lines`, humanize(lines.plural)],
    // What one line is called in the history of the record.
    ...(e.history === true ? [[`${lineKey}.name`, humanize(lines.entity)] as [string, string]] : []),
    ...lines.fields.map((f): [string, string] => [`${lineKey}.field.${f.name}`, fieldLabel(f, lines.fields)]),
    ...lines.computed.map((c): [string, string] => [`${lineKey}.field.${c.name}`, humanize(capital(c.name))]),
    ...lines.totals.map((c): [string, string] => [`${key}.field.${c.name}`, humanize(capital(c.name))]),
    ...lines.fields.flatMap((f) =>
      (f.values ?? []).map((v): [string, string] => [`${lineKey}.value.${f.name}.${v}`, humanize(v)]),
    ),
  ];
  const en = [...domain];
  const cs: [string, string][] = [];
  if (lines.fields.some((f) => f.values !== undefined && !(f.required && f.default !== undefined))) {
    en.push([`${lineKey}.noValue`, "Not set"]);
    cs.push([`${lineKey}.noValue`, "Nezadáno"]);
  }
  const references = lines.fields.filter((f) => f.reference !== undefined);
  const searched = references.filter((f) => lines.references[f.name]?.lookup !== true);
  for (const reference of searched) {
    const words = humanize(reference.reference ?? "").toLowerCase();
    en.push([
      `${lineKey}.find.${reference.name}`,
      `Find ${"aeiou".includes(words.charAt(0)) ? "an" : "a"} ${words}`,
    ]);
    cs.push([`${lineKey}.find.${reference.name}`, "Najít záznam"]);
  }
  if (searched.length > 0) {
    en.push([`${lineKey}.pickMore`, "Only the first matches are shown: type more to narrow the list."]);
    cs.push([`${lineKey}.pickMore`, "Zobrazí se jen první shody: pište dál a seznam se zúží."]);
  }
  if (references.some((f) => !f.required)) {
    en.push([`${lineKey}.pickNone`, "None"]);
    cs.push([`${lineKey}.pickNone`, "Žádný"]);
  }
  if (e.create) {
    en.push(
      [`${key}.discard.title`, "Discard what you typed?"],
      [`${key}.discard.detail`, "It is not saved."],
      [`${key}.discard.confirm`, "Discard"],
    );
    cs.push(
      [`${key}.discard.title`, "Zahodit, co jste napsali?"],
      [`${key}.discard.detail`, "Není to uložené."],
      [`${key}.discard.confirm`, "Zahodit"],
    );
  }
  return { en, words: domain, cs };
}

const capital = (wire: string): string => wire.charAt(0).toUpperCase() + wire.slice(1);

/** The sample line of the generated tests, and the properties of the sample record that hold the lines and totals. */
export function lineSample(e: EntityDefinition): string[] {
  const lines = e.lines;
  if (lines === undefined) return [];
  const properties = [
    `id: "l1"`,
    ...lines.fields.map((f) => `${f.name}: ${jsonSample(f)}`),
    ...lines.computed.map((c) => `${c.name}: 37.5`),
  ];
  return [`  lines: [{ ${properties.join(", ")} }],`, ...lines.totals.map((c) => `  ${c.name}: 37.5,`)];
}

/** The test of a create with a line: what is typed is sent, and nothing the server computes is. Appended to the generated tests. */
export function lineTests(names: Names, headSteps: string): string {
  const e = names.definition;
  const lines = e.lines;
  if (lines === undefined || !e.create) return "";
  const targets = targetsOf(asEntity(e, lines));
  const steps: string[] = [];
  const sent: string[] = [];
  for (const field of formFieldsOf(lines.fields)) {
    if (!field.required || field.type === "bool") continue;
    const target = targets.get(field.name);
    const label = labelPattern(field, lines.fields).replace(/\$$/, "") + ", line 1$";
    const box = `screen.getAllByLabelText(/${label}/)[0] as HTMLInputElement`;
    if (target !== undefined && target.lookup !== true) {
      steps.push(
        `    fireEvent.change(${box}, { target: { value: "Sample" } });`,
        `    fireEvent.click(await screen.findByRole("option", { name: "${targetName(target)}" }));`,
      );
    } else if (target !== undefined) {
      steps.push(
        "    await waitFor(() => {",
        `      expect((${box}).textContent).toContain("${targetName(target)}");`,
        "    });",
        `    fireEvent.change(${box}, { target: { value: "${targetId}" } });`,
      );
    } else {
      steps.push(`    fireEvent.change(${box}, { target: { value: "${typedSample(field)}" } });`);
    }
    const numeric = field.type === "int" || field.type === "long" || field.type === "decimal";
    const value = target !== undefined ? targetId : typedSample(field);
    if (field.type !== "datetime")
      sent.push(`      ${field.name}: ${numeric ? value : JSON.stringify(value)},`);
  }
  if (sent.length === 0) return "";
  return [
    "",
    "",
    '  it("sends the lines with a new @entityword@, and nothing the server computes", async () => {',
    "    const { client, calls } = fakeClient({",
    '      "GET /api/v1/@plural@": list([]),',
    '      "POST /api/v1/@plural@": () => @entity@,',
    '      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,',
    ...(computes(lines) ? ['      "POST /api/v1/@plural@/actions/preview": () => @entity@,'] : []),
    "    });",
    "    page(client, readAndCreate);",
    '    fireEvent.click((await screen.findAllByRole("button", { name: "New @entityword@" }))[0] as HTMLElement);',
    headSteps + '    fireEvent.click(screen.getByRole("button", { name: "Add line" }));',
    ...steps,
    '    fireEvent.click(screen.getByRole("button", { name: "Create" }));',
    "    await waitFor(() => {",
    '      expect(calls.some((c) => c.method === "POST" && c.path === "/api/v1/@plural@")).toBe(true);',
    "    });",
    '    const post = calls.find((c) => c.method === "POST" && c.path === "/api/v1/@plural@")?.options as { body: { lines: Record<string, unknown>[] } };',
    "    expect(post.body.lines).toHaveLength(1);",
    "    expect(post.body.lines[0]).toMatchObject({",
    ...sent,
    "    });",
    ...lines.computed.map((c) => `    expect("${c.name}" in (post.body.lines[0] ?? {})).toBe(false);`),
    "  });",
  ].join("\n");
}
