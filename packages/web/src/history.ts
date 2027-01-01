// What the screens of an entity with `history` (hub `spec/history.md`) add: the _History_ part of the record's page and its test. It works on the filled page, so it takes the same fields and lines the record is shown with,
// whatever else the entity has (lines, an owner, soft delete).
import type { EntityDefinition } from "./definition.ts";
import type { Names } from "./screens.ts";

/** The permission that shows the part; the record's read is already held by whoever sees the record. */
const permissionOf = (e: EntityDefinition): string => `${e.module}.${e.plural}.ReadHistory`;

/** The related part, written after the sections of the entities that refer to this one, so the history is the last. */
export function historyPart(names: Names): string {
  const e = names.definition;
  if (e.history !== true) return "";
  const row = names.camel;
  const key = `${names.moduleKey}.${names.camel}`;
  const lines = e.lines;
  return [
    "        {",
    '          id: "history",',
    '          title: t("shell.history.title"),',
    `          permission: "${permissionOf(e)}",`,
    `          render: (${row}) => (`,
    "            <RecordHistory",
    // A change makes a new version: the history is then read again.
    ...(e.update || e.delete ? [`              key={String(${row}.version)}`] : []),
    "              list={(cursor, signal) =>",
    `                client.get("/api/v1/${e.apiPath}/{${e.idParam}}/history", {`,
    `                  path: { ${e.idParam}: ${row}.id },`,
    "                  query: { limit: 20, ...(cursor === undefined ? {} : { cursor }) },",
    "                  signal,",
    "                })",
    "              }",
    ...(lines === undefined
      ? ["              fields={historyFields}"]
      : [
          "              fields={[...historyFields, ...(historyLines.totals ?? [])]}",
          "              lines={{",
          `                label: t("${key}.line.name"),`,
          "                fields: [...historyLines.specs, ...(historyLines.computed ?? [])],",
          `                parentProperty: "${lines.parentProperty}",`,
          "              }}",
        ]),
    "            />",
    "          ),",
    "        },",
    "",
  ].join("\n");
}

/** The fields and the lines of the record's page, named, so that the part above can show a change as the page shows the record. */
export function applyHistory(page: string, names: Names): string {
  const e = names.definition;
  if (e.history !== true) return page;
  const declared: string[] = [];
  const name = (text: string, prop: string, constant: string): string => {
    // The record's page is the last component of the file: its props are the last of their name.
    const found = [...text.matchAll(new RegExp(`\\n      ${prop}=\\{(use\\w+\\(\\))\\}\\n`, "g"))].pop();
    if (found === undefined) throw new Error(`the page has no ${prop} to show the history with`);
    declared.push(`  const ${constant} = ${found[1] ?? ""};`);
    return `${text.slice(0, found.index)}\n      ${prop}={${constant}}\n${text.slice(found.index + found[0].length)}`;
  };
  let text = name(page, "fields", "historyFields");
  if (e.lines !== undefined) text = name(text, "lines", "historyLines");
  const at = text.lastIndexOf("\n  return (\n    <RecordSection<");
  if (at < 0) throw new Error("the page has no record section");
  return `${text.slice(0, at)}\n${declared.join("\n")}${text.slice(at)}`;
}

/** The test of the part: shown to a person who may read the history, and nothing asked for without the permission. */
export function historyTests(names: Names): string {
  const e = names.definition;
  if (e.history !== true) return "";
  return [
    "",
    "",
    '  it("shows the history of the open @entityword@ to a person who may read it, and asks for none without that permission", async () => {',
    "    const answers = {",
    '      "GET /api/v1/@plural@": list([@entity@]),',
    '      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,',
    '      "GET /api/v1/@plural@/{@idParam@}/history": list([',
    '        { id: "h1", occurredAt: "2026-01-31T10:00:00Z", actor: { type: "user", id: "u1", name: "History Person" }, kind: "create", changes: [] },',
    "      ]),",
    "    };",
    "    const reader = fakeClient(answers);",
    `    page(reader.client, [...readAndCreate, "${permissionOf(e)}"]);`,
    '    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));',
    '    expect(await screen.findByText("History Person")).toBeTruthy();',
    "    cleanup();",
    "    const other = fakeClient(answers);",
    "    page(other.client, readAndCreate);",
    '    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));',
    '    await screen.findByRole("region", { name: "@DisplayValue@" });',
    '    expect(screen.queryByText("History Person")).toBeNull();',
    '    expect(other.calls.some((call) => call.path.endsWith("/history"))).toBe(false);',
    "  });",
  ].join("\n");
}
