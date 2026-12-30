// A string field of long text (the backend's `text` type): a textarea, no column of a list, never the name of a row.
import { describe, expect, it } from "vitest";
import { displayOf, parseDefinition } from "./definition.ts";
import type { EntityDefinition } from "./definition.ts";
import { screenFiles } from "./screens.ts";

const article: EntityDefinition = {
  definitionVersion: 2,
  module: "Library",
  entity: "Article",
  plural: "Articles",
  apiPath: "articles",
  idParam: "articleId",
  operationPrefix: "libraryArticles",
  fields: [
    { name: "body", type: "string", required: true, length: 20000, long: true },
    { name: "title", type: "string", required: false, length: 120 },
  ],
  create: true,
  update: true,
  delete: true,
  deletePermission: "Delete",
  references: {},
};
const page = screenFiles(article).find((f) => f.path === "article.tsx")?.text ?? "";

describe("long text in a definition", () => {
  it("is not what names a row, even when it is the only required text", () => {
    expect(displayOf(parseDefinition(article)).name).toBe("title");
  });

  it("is refused where display would name a row by it", () => {
    expect(() => parseDefinition({ ...article, display: "body" })).toThrow(/display names body, a long text/);
  });

  it("is refused as the code or the name of a lookup", () => {
    for (const long of ["code", "name"]) {
      const lookup = {
        ...article,
        definitionVersion: 2,
        lookup: true,
        fields: [
          { name: "code", type: "string", required: true, long: long === "code" },
          { name: "name", type: "string", required: true, long: long === "name" },
          { name: "sortOrder", type: "int", required: true },
        ],
      };
      expect(() => parseDefinition(lookup)).toThrow(new RegExp(`${long} of a lookup names its rows`));
    }
  });

  it("asks for display when it is the only text, and then names a row by the short id", () => {
    const only = { ...article, fields: [{ name: "body", type: "string", required: true, long: true }] };
    expect(() => parseDefinition(only)).toThrow(/long text never does\): give "display"/);

    const named = screenFiles(parseDefinition({ ...only, display: "id" }));
    const list = named.find((f) => f.path === "article.tsx")?.text ?? "";
    expect(list).toContain(`id: "id"`);
    expect(list).not.toContain(`id: "body"`);
  });

  it("is refused on a field that is no string", () => {
    const fields = [{ name: "count", type: "int", required: false, long: true }];
    expect(() => parseDefinition({ ...article, fields })).toThrow(/long is true or false/);
  });

  it("is a textarea with its limit, and no column of the list", () => {
    expect(page).toMatch(/name: "body",[^}]*type: "textarea",[^}]*maxLength: 20000/);
    expect(page).not.toContain(`id: "body"`);
    expect(page).toContain(`id: "title"`);
  });

  it("is named by the export as what the file does not have", () => {
    expect(page).toMatch(/exportLeftOut: \[t\("[^"]+\.field\.body"\)\]/);
  });
});
