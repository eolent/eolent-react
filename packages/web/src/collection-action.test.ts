import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { addToMessages, addToPage } from "./collection-action.ts";
import type { EntityDefinition } from "./definition.ts";

const golden = (path: string): string =>
  readFileSync(fileURLToPath(new URL(`../golden/${path}`, import.meta.url)), "utf8");

const ticket: EntityDefinition = {
  definitionVersion: 2,
  module: "Tracker",
  entity: "Ticket",
  plural: "Tickets",
  apiPath: "tickets",
  idParam: "ticketId",
  operationPrefix: "trackerTickets",
  fields: [{ name: "title", type: "string", required: true, length: 120 }],
  create: true,
  update: true,
  delete: false,
  deletePermission: "Delete",
  references: {},
};

describe("a collection action on a list page", () => {
  const page = golden("v2-modules/tracker/ticket.tsx");
  const messages = golden("v2-modules/tracker/ticket.messages.ts");
  const action = { verb: "RefreshAll", route: "refresh-all", body: false };

  it("puts a CollectionAction at the marker of the page's actions, with the page's controls", () => {
    const text = addToPage(page, ticket, action);
    expect(text).toContain('<CollectionAction\n          label={t("tracker.ticket.refreshAll")}');
    expect(text).toContain('permission="Tracker.Tickets.RefreshAll"');
    expect(text).toContain('run={() => client.post("/api/v1/tickets/actions/refresh-all")}');
    expect(text).toContain("onDone={controls.reload}");
    expect(text).toContain("actions: (controls) => (");
    expect(text).toMatch(/import \{ [^}]*CollectionAction[^}]* \} from "@eolent\/shell";/);
    expect(text.indexOf("<CollectionAction")).toBeLessThan(text.indexOf("{/* eolent:collection-actions */}"));
  });

  it("sends an empty body when the request has properties", () => {
    expect(addToPage(page, ticket, { ...action, body: true })).toContain(
      'client.post("/api/v1/tickets/actions/refresh-all", { body: {} })',
    );
  });

  it("adds a second action beside the first", () => {
    const first = addToPage(page, ticket, action);
    const second = addToPage(first, ticket, { verb: "Archive", route: "archive", body: false });
    expect(second).toContain('"/api/v1/tickets/actions/archive"');
    expect(second).toContain('"/api/v1/tickets/actions/refresh-all"');
    expect(second.match(/<CollectionAction\n/g)).toHaveLength(2);
    expect(second.match(/actions: \(controls\)/g)).toHaveLength(1);
  });

  it("changes nothing the second time", () => {
    const once = addToPage(page, ticket, action);
    expect(addToPage(once, ticket, action)).toBe(once);
  });

  it("refuses a page without the marker, and says what to do", () => {
    expect(() => addToPage(page.replace("{/* eolent:collection-actions */}", ""), ticket, action)).toThrow(
      /add the registration by hand/,
    );
  });

  it("adds the two texts in both cultures, once", () => {
    const text = addToMessages(messages, ticket, action);
    expect(text).toContain('"tracker.ticket.refreshAll": "Refresh all",');
    expect(text).toContain('"tracker.ticket.refreshAll.done": "Done",');
    expect(text).toContain('"tracker.ticket.refreshAll.done": "Hotovo",');
    expect(addToMessages(text, ticket, action)).toBe(text);
  });
});
