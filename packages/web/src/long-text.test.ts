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

  it("is refused on a field that is no string", () => {
    const fields = [{ name: "count", type: "int", required: false, long: true }];
    expect(() => parseDefinition({ ...article, fields })).toThrow(/long is true or false/);
  });

  it("is a textarea with its limit, and no column of the list", () => {
    expect(page).toMatch(/name: "body",[^}]*type: "textarea",[^}]*maxLength: 20000/);
    expect(page).not.toContain(`id: "body"`);
    expect(page).toContain(`id: "title"`);
  });
});
