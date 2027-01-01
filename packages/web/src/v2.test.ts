// Definition version 2: fixed values with a default, the plural of a reference's target, and the children sections,
// against golden/v2-modules (the gate run's Tracker module), and the command line placing the sections.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main } from "./cli.ts";
import { displayOf, parseDefinition } from "./definition.ts";
import {
  moduleIndex,
  registerInModule,
  screenFiles,
  sectionImportsMarker,
  sectionsMarker,
} from "./screens.ts";
import { registerSection, sectionFiles, sectionsOf } from "./sections.ts";
import type { EntityDefinition } from "./definition.ts";

// The Tracker module that golden/v2-modules was written from: a ticket with a status of fixed values and a category from a
// lookup, and a comment that must belong to a ticket (the gate run's module), with Kotlin's names.
const categoryV2: EntityDefinition = {
  definitionVersion: 2,
  module: "Tracker",
  entity: "Category",
  plural: "Categories",
  apiPath: "categories",
  idParam: "categoryId",
  operationPrefix: "trackerCategories",
  lookup: true,
  fields: [
    { name: "code", type: "string", required: true, length: 40 },
    { name: "name", type: "string", required: true, length: 200 },
    { name: "sortOrder", type: "int", required: true },
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
};

const ticketV2: EntityDefinition = {
  definitionVersion: 2,
  module: "Tracker",
  entity: "Ticket",
  plural: "Tickets",
  apiPath: "tickets",
  idParam: "ticketId",
  operationPrefix: "trackerTickets",
  fields: [
    { name: "title", type: "string", required: true, length: 200 },
    {
      name: "status",
      type: "string",
      required: true,
      length: 20,
      values: ["Open", "InProgress", "Closed"],
      default: "Open",
    },
    { name: "priority", type: "string", required: false, length: 10, values: ["Low", "High"] },
    { name: "categoryId", type: "guid", required: true, reference: "Category" },
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {
    categoryId: {
      entity: "Category",
      plural: "Categories",
      apiPath: "categories",
      idParam: "categoryId",
      display: "name",
      lookup: true,
    },
  },
};

const commentV2: EntityDefinition = {
  definitionVersion: 2,
  module: "Tracker",
  entity: "Comment",
  plural: "Comments",
  apiPath: "comments",
  idParam: "commentId",
  operationPrefix: "trackerComments",
  fields: [
    { name: "body", type: "string", required: true, length: 2000 },
    { name: "ticketId", type: "guid", required: true, reference: "Ticket" },
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {
    ticketId: {
      entity: "Ticket",
      plural: "Tickets",
      apiPath: "tickets",
      idParam: "ticketId",
      display: "title",
    },
  },
};

const golden = fileURLToPath(new URL("../golden/v2-modules/tracker", import.meta.url));
const walk = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

describe("the screens of version 2, against golden/v2-modules", () => {
  const written = new Map<string, string>();
  const all = [categoryV2, ticketV2, commentV2];
  for (const e of all) for (const f of screenFiles(e)) written.set(f.path, f.text);
  // The comments of a ticket; a lookup's page gets no section (a category is named by many tickets).
  for (const section of sectionsOf(commentV2, all)) {
    for (const f of sectionFiles(section)) written.set(f.path, f.text);
    written.set("ticket.tsx", registerSection(written.get("ticket.tsx") ?? "", section));
  }
  written.set(
    "index.ts",
    all.reduce((t, e) => registerInModule(t, e), moduleIndex("Tracker")),
  );
  if (process.env.EOLENT_WRITE_GOLDEN === "1") {
    for (const [path, text] of written) writeFileSync(join(golden, path), text);
  }
  const expected = walk(golden).map((file) => relative(golden, file));

  it.each(expected)("%s is the same", (path) => {
    expect(written.get(path)).toBe(readFileSync(join(golden, path), "utf8"));
  });

  it("writes no other file", () => {
    expect([...written.keys()].sort()).toEqual([...expected].sort());
  });

  it("places a section once, and the same section a second time changes nothing", () => {
    const page = written.get("ticket.tsx") ?? "";
    const [section] = sectionsOf(ticketV2, [commentV2]);
    expect(section).toBeDefined();
    if (section === undefined) return;
    expect(page.match(/<TicketComments /g)).toHaveLength(1);
    expect(registerSection(page, section)).toBe(page);
  });

  it("places a section in a page written before the detail was a RecordSection, at that page's marker", () => {
    const [section] = sectionsOf(ticketV2, [commentV2]);
    expect(section).toBeDefined();
    if (section === undefined) return;
    const old = `${sectionImportsMarker}\n      </div>\n      ${sectionsMarker}\n    </Section>\n`;
    const page = registerSection(old, section);
    expect(page).toContain(`      <TicketComments ticketId={ticket.id} />\n      ${sectionsMarker}`);
    expect(page).not.toContain("permission:");
    expect(registerSection(page, section)).toBe(page);
  });

  it("writes reference tests that hold when a row names two records (the sample gives both the same id)", () => {
    const twice: EntityDefinition = {
      ...commentV2,
      fields: [
        ...commentV2.fields,
        { name: "categoryId", type: "guid", required: false, reference: "Category" },
      ],
      references: {
        ...commentV2.references,
        categoryId: {
          entity: "Category",
          plural: "Categories",
          apiPath: "categories",
          idParam: "categoryId",
          display: "name",
          lookup: true,
        },
      },
    };
    const text = screenFiles(twice).find((f) => f.path === "comment.test.tsx")?.text ?? "";
    expect(text).toContain("reads no category for a person who may not read them");
    expect(text).toContain("reads no ticket for a person who may not read them");
    expect(text).not.toMatch(/findByText\("11111111-/);
  });

  it("imports nothing it does not use in the section of records that are only read", () => {
    const [section] = sectionsOf(ticketV2, [{ ...commentV2, create: false, update: false, delete: false }]);
    expect(section).toBeDefined();
    if (section === undefined) return;
    const text = sectionFiles(section)[0]?.text ?? "";
    expect(text).not.toContain("Button");
    expect(text).not.toContain("operations");
  });

  it("writes a moment in a section for the reader's culture, as a list does", () => {
    const text = (fields: EntityDefinition["fields"]): string => {
      const [section] = sectionsOf(ticketV2, [{ ...commentV2, fields }]);
      return section === undefined ? "" : (sectionFiles(section)[0]?.text ?? "");
    };
    const dated = text([...commentV2.fields, { name: "seenAt", type: "datetime", required: false }]);
    expect(dated).toContain("  const dateTime = useDateTime();");
    expect(dated).toContain("<TableCell>{dateTime(textOf(comment.seenAt))}</TableCell>");
    expect(dated).toMatch(/import \{[^}]*useDateTime[^}]*\} from "@eolent\/shell";/);
    expect(text(commentV2.fields)).not.toContain("useDateTime");
  });

  it("writes a 64-bit number, which may arrive as a string, as a number into the file of an export", () => {
    const page = (fields: EntityDefinition["fields"], display?: string): string =>
      screenFiles({ ...commentV2, fields, ...(display === undefined ? {} : { display }) })
        .map((file) => file.text)
        .join("\n");
    const number = { name: "number", type: "long", required: true, readOnly: true } as const;
    for (const written of [
      page([...commentV2.fields, number]),
      page([number, ...commentV2.fields], "number"),
    ]) {
      expect(written).toContain("value: (comment) => wholeNumberCell(comment.number),");
      expect(written).toMatch(/import \{[^}]*wholeNumberCell[^}]*\} from "@eolent\/shell";/);
      expect(written).not.toContain(
        'filter: { kind: "text" },\n      cell: (comment) => textOf(comment.number)',
      );
    }
    expect(page(commentV2.fields)).not.toContain("wholeNumberCell");
  });

  it("gives a lookup's page no section of the records that name it", () => {
    expect(sectionsOf(categoryV2, [ticketV2, commentV2])).toEqual([]);
    expect(sectionsOf(ticketV2, [categoryV2, commentV2]).map((s) => s.child.entity)).toEqual(["Comment"]);
  });

  it("finds the same section from either side, and none for version 1", () => {
    expect(sectionsOf(ticketV2, [commentV2]).map((s) => s.child.entity)).toEqual(["Comment"]);
    expect(sectionsOf(commentV2, [ticketV2]).map((s) => s.parent.entity)).toEqual(["Ticket"]);
    const v1 = {
      ...commentV2,
      definitionVersion: 1 as const,
      references: {
        ticketId: { entity: "Ticket", apiPath: "tickets", idParam: "ticketId", display: "title" },
      },
    };
    expect(sectionsOf(ticketV2, [v1])).toEqual([]);
  });

  it("names a row by a free text field before a field of fixed values", () => {
    expect(
      displayOf({
        ...ticketV2,
        fields: [ticketV2.fields[1], ticketV2.fields[0]].filter((f) => f !== undefined),
      }).name,
    ).toBe("title");
  });
});

describe("the rules of version 2", () => {
  const v2 = JSON.parse(JSON.stringify(commentV2)) as Record<string, unknown>;
  const ticket = JSON.parse(JSON.stringify(ticketV2)) as Record<string, unknown>;
  const withField = (field: Record<string, unknown>) => ({
    ...ticket,
    fields: [{ name: "title", type: "string", required: true, length: 200 }, field],
  });

  it("reads version 1 and 2 and refuses another", () => {
    expect(parseDefinition(v2).definitionVersion).toBe(2);
    expect(() => parseDefinition({ ...v2, definitionVersion: 3 })).toThrow(
      "definitionVersion must be 1 or 2",
    );
  });

  it("asks for the plural of a reference's target in version 2 and refuses it in version 1", () => {
    expect(() =>
      parseDefinition({
        ...v2,
        references: {
          ticketId: { entity: "Ticket", apiPath: "tickets", idParam: "ticketId", display: "title" },
        },
      }),
    ).toThrow("the plural of references.ticketId must be a PascalCase name");
    expect(() => parseDefinition({ ...v2, definitionVersion: 1 })).toThrow(
      "the plural of references.ticketId needs definitionVersion 2",
    );
  });

  it("refuses values that are not codes of a string field, a default outside them, and either in version 1", () => {
    expect(() =>
      parseDefinition(withField({ name: "size", type: "int", required: false, values: ["Big"] })),
    ).toThrow("only a string field takes values");
    expect(() =>
      parseDefinition(
        withField({ name: "status", type: "string", required: true, length: 20, values: ["open"] }),
      ),
    ).toThrow("must be a PascalCase code");
    expect(() =>
      parseDefinition(
        withField({ name: "status", type: "string", required: true, length: 20, values: ["Open", "Open"] }),
      ),
    ).toThrow("is given twice");
    expect(() =>
      parseDefinition(
        withField({ name: "status", type: "string", required: true, length: 4, values: ["Closed"] }),
      ),
    ).toThrow("longer than its length");
    expect(() =>
      parseDefinition(
        withField({
          name: "status",
          type: "string",
          required: true,
          length: 20,
          values: ["Open"],
          default: "Closed",
        }),
      ),
    ).toThrow("must be one of its values");
    expect(() =>
      parseDefinition({
        ...withField({ name: "status", type: "string", required: true, length: 20, values: ["Open"] }),
        definitionVersion: 1,
      }),
    ).toThrow("need definitionVersion 2");
  });
});

describe("eolent-web screens with version 2", () => {
  let folder = "";
  let out = "";
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "eolent-web-v2-"));
    out = "";
    vi.spyOn(process.stdout, "write").mockImplementation((text) => {
      out += String(text);
      return true;
    });
    vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  const web = (): string => join(folder, "web");
  const run = (...args: string[]): Promise<number> => main([...args, "--web", web()]);
  const entities = (): string => join(folder, "entities");
  const write = (name: string, value: unknown): void => {
    mkdirSync(entities(), { recursive: true });
    writeFileSync(join(entities(), name), JSON.stringify(value));
  };
  const add = (): Promise<number> =>
    run(
      "add",
      "--name",
      "Tickets",
      "--eolent-version",
      "0.2.0-alpha.6",
      "--api-url",
      "http://localhost:8081",
    );

  it("places the comments under the ticket whichever has its screens first", async () => {
    await add();
    write("Ticket.json", ticketV2);
    write("Comment.json", commentV2);
    expect(await run("screens", "--definition", join(entities(), "Ticket.json"))).toBe(0);
    // The comments have no screens yet: no section.
    expect(existsSync(join(web(), "src/modules/tracker/ticket-comments.tsx"))).toBe(false);
    expect(await run("screens", "--definition", join(entities(), "Comment.json"))).toBe(0);
    const page = readFileSync(join(web(), "src/modules/tracker/ticket.tsx"), "utf8");
    expect(page).toContain('import { TicketComments } from "./ticket-comments.tsx";');
    expect(page).toContain("<TicketComments ticketId={ticket.id} />");
    expect(existsSync(join(web(), "src/modules/tracker/ticket-comments.test.tsx"))).toBe(true);
    out = "";
    expect(await run("screens", "--definition", join(entities(), "Ticket.json"), "--json")).toBe(0);
    const repeat = JSON.parse(out) as { steps: { status: string }[] };
    expect(new Set(repeat.steps.map((s) => s.status))).toEqual(new Set(["skipped"]));
  });

  it("leaves a parent's page without the markers as it is and says what to add", async () => {
    await add();
    write("Ticket.json", ticketV2);
    write("Comment.json", commentV2);
    await run("screens", "--definition", join(entities(), "Ticket.json"));
    const path = join(web(), "src/modules/tracker/ticket.tsx");
    const edited = readFileSync(path, "utf8").replace(/^.*eolent:(section|related).*\n/gm, "");
    writeFileSync(path, edited);
    out = "";
    expect(await run("screens", "--definition", join(entities(), "Comment.json"), "--json")).toBe(0);
    expect(readFileSync(path, "utf8")).toBe(edited);
    const report = JSON.parse(out) as { steps: { target: string; status: string; detail?: string }[] };
    const step = report.steps.find((s) => s.target === path);
    expect(step?.status).toBe("skipped");
    expect(step?.detail).toContain("<TicketComments ticketId={ticket.id} />");
    expect(existsSync(join(web(), "src/modules/tracker/ticket-comments.tsx"))).toBe(true);
  });

  it("reports another definition of the folder that cannot be read, and writes this entity's screens", async () => {
    await add();
    write("Ticket.json", ticketV2);
    writeFileSync(join(entities(), "Comment.json"), "{ not json");
    out = "";
    expect(await run("screens", "--definition", join(entities(), "Ticket.json"), "--json")).toBe(0);
    const report = JSON.parse(out) as { steps: { target: string; status: string; detail?: string }[] };
    const step = report.steps.find((s) => s.target === join(entities(), "Comment.json"));
    expect(step?.status).toBe("skipped");
    expect(step?.detail).toContain("the sections it would give are not written");
    expect(existsSync(join(web(), "src/modules/tracker/ticket.tsx"))).toBe(true);
  });
});

describe("the Files part of a record's page (attachments)", () => {
  const withFiles: EntityDefinition = { ...commentV2, attachments: true };
  const page = (e: EntityDefinition): string =>
    screenFiles(e).find((f) => f.path === "comment.tsx")?.text ?? "";

  it("adds the part with the entity's own file operations, and sends and removes only for who may update", () => {
    const text = page(withFiles);
    expect(text).toContain("RecordFiles,");
    expect(text).toContain('id: "files"');
    expect(text).toContain('permission: "Tracker.Comments.Read"');
    expect(text).toContain('client.get("/api/v1/comments/{commentId}/files"');
    expect(text).toContain('client.download("/api/v1/comments/{commentId}/files/{fileId}/content"');
    expect(text).toContain('client.upload("/api/v1/comments/{commentId}/files"');
    expect(text).toContain('client.delete("/api/v1/comments/{commentId}/files/{fileId}"');
    expect(text).toContain('const canChangeFiles = usePermission("Tracker.Comments.Update");');
    // The marker for the sections of other entities stays below it.
    expect(text.indexOf('id: "files"')).toBeLessThan(text.indexOf("// eolent:related"));
  });

  it("defines t in the detail, which the title of the files part uses, also for an entity that cannot be removed", () => {
    const detail = (text: string): string =>
      text.slice(
        text.indexOf("function CommentDetail("),
        text.indexOf("return (", text.indexOf("function CommentDetail(")),
      );
    const noDelete: EntityDefinition = { ...withFiles, delete: false };
    expect(detail(page(noDelete))).toContain("const t = useT();");
    expect(page(noDelete)).toContain('title: t("shell.files.title")');
    expect(detail(page({ ...noDelete, attachments: false }))).not.toContain("const t = useT();");
    expect(detail(page({ ...withFiles, delete: true }))).toContain("const t = useT();");
  });

  it("lets files be chosen in the create form, sent after the record is saved, only for who may update", () => {
    const text = page(withFiles);
    expect(text).toContain("FilesToAdd,");
    expect(text).toContain("useFilesAtCreation,");
    expect(text).toContain("const newFiles = useFilesAtCreation();");
    expect(text).toContain('const canAddFiles = usePermission("Tracker.Comments.Update");');
    expect(text).toContain("<FilesToAdd files={newFiles.files}");
    expect(text).toContain("const open = await newFiles.send((file, signal) =>");
    expect(text).toContain("if (!open) {");
    expect(text).toContain(
      'client.upload("/api/v1/comments/{commentId}/files", { path: { commentId: comment.id }, file, signal })',
    );
    expect(text).toContain("change.pending || newFiles.sending");
    // The record is created first: the files follow the create, never precede it.
    expect(text.indexOf("client.post(")).toBeLessThan(text.indexOf("newFiles.send("));
  });

  it("changes nothing in the create form of an entity without attachments", () => {
    expect(page(commentV2)).not.toContain("FilesToAdd");
    expect(page(commentV2)).not.toContain("newFiles");
    expect(page(commentV2)).not.toContain(".then(async");
  });

  it("changes nothing for an entity without attachments", () => {
    expect(page(commentV2)).not.toContain("RecordFiles");
    expect(page(commentV2)).not.toContain("canChangeFiles");
  });

  it("is read from the definition and needs version 2", () => {
    expect(parseDefinition(JSON.parse(JSON.stringify(withFiles))).attachments).toBe(true);
    const v1 = {
      ...withFiles,
      definitionVersion: 1,
      fields: [{ name: "body", type: "string", required: true }],
      references: {},
    };
    expect(() => parseDefinition(JSON.parse(JSON.stringify(v1)))).toThrow(
      /attachments needs definitionVersion 2/,
    );
    expect(() => parseDefinition({ ...withFiles, attachments: "yes" })).toThrow(
      /attachments must be true or false/,
    );
  });
});

// An entity whose only text field has fixed values is named by that field: the generated tests must look for what its sample row holds.
describe("the tests of an entity named by a field of fixed values", () => {
  const signal: EntityDefinition = {
    definitionVersion: 2,
    module: "Traffic",
    entity: "Signal",
    plural: "Signals",
    apiPath: "signals",
    idParam: "signalId",
    operationPrefix: "trafficSignals",
    fields: [{ name: "status", type: "string", required: true, length: 10, values: ["Red", "Green"] }],
    create: true,
    update: true,
    delete: true,
    deletePermission: "Delete",
    references: {},
  };

  it("expect the value of the sample row as its name, in the link and in the record", () => {
    const test = screenFiles(parseDefinition(signal)).find((file) => file.path === "signal.test.tsx")?.text;
    expect(test).toContain('status: "Red",');
    expect(test).toContain('findByRole("link", { name: "Red" })');
    expect(test).toContain('findByRole("region", { name: "Red" })');
    expect(test).not.toContain("Sample status");
  });
});
