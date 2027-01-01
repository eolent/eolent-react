// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RecordHistory } from "./record-history.tsx";
import type { HistoryEntry, RecordHistoryProps } from "./record-history.tsx";
import type { FieldSpec } from "./forms.tsx";

afterEach(cleanup);

const fields: readonly FieldSpec[] = [
  { name: "title", label: "Title" },
  { name: "state", label: "State", type: "select", options: [{ value: "open", label: "Still open" }] },
  { name: "customerId", label: "Customer", labelField: "customerIdName" },
  { name: "ownerUserId", label: "Owner", labelField: "ownerUserIdName" },
  { name: "paid", label: "Paid", display: "boolean" },
];

const lines = {
  label: "Order line",
  parentProperty: "orderId",
  fields: [{ name: "description", label: "Description" }],
};

const ada = { type: "user", id: "u-1", name: "Ada Example" };

function entry(change: Partial<HistoryEntry> & { id: string }): HistoryEntry {
  return { occurredAt: "2026-12-30T14:05:00Z", actor: ada, kind: "update", changes: [], ...change };
}

function show(items: readonly HistoryEntry[], props: Partial<RecordHistoryProps> = {}) {
  const list = vi.fn(() => Promise.resolve({ items, nextCursor: null }));
  render(<RecordHistory list={list} fields={fields} lines={lines} {...props} />);
  return list;
}

const rows = async () => (await screen.findAllByRole("listitem")).map((item) => item.textContent);

describe("RecordHistory", () => {
  it("says who changed what, with the old and the new value under the field's label", async () => {
    show([
      entry({
        id: "1",
        changes: [
          { path: "/state", old: "open", new: "closed" },
          { path: "/paid", old: false, new: true },
          { path: "/customerId", old: "c-1", new: "c-2", oldName: "Acme", newName: "Globex" },
          { path: "/title", new: "Second" },
        ],
      }),
    ]);
    const [row] = await rows();
    expect(row).toContain("Changed");
    expect(row).toContain("Ada Example");
    expect(row).toContain("StateStill open → closed");
    expect(row).toContain("PaidNo → Yes");
    expect(row).toContain("CustomerAcme → Globex");
    expect(row).toContain("Titleempty → Second");
  });

  it("says a user or a record with the id where no name is given, and whom an agent acted for", async () => {
    show([
      entry({
        id: "1",
        actor: { type: "agent", id: "a-1" },
        onBehalfOf: { type: "user", id: "u-2" },
        changes: [
          { path: "/customerId", old: "c-1", new: "c-2" },
          { path: "/ownerUserId", old: "u-3", new: "u-4" },
        ],
      }),
    ]);
    const [row] = await rows();
    expect(row).toContain("An agent (a-1)");
    expect(row).toContain("for A user (u-2)");
    expect(row).toContain("A record (c-1) → A record (c-2)");
    expect(row).toContain("A user (u-3) → A user (u-4)");
  });

  it("says that a value is hidden and shows none of it", async () => {
    show([entry({ id: "1", changes: [{ path: "/accountNumber", redacted: true }] })]);
    const [row] = await rows();
    expect(row).toContain("accountNumberValue hidden");
    expect(row).not.toContain("→");
  });

  it("shows no value of a secret field, also one the server did not redact", async () => {
    show([entry({ id: "1", changes: [{ path: "/apiKey", old: "abc123", new: "def456" }] })], {
      fields: [{ name: "apiKey", label: "Key", secret: true }],
    });
    const [row] = await rows();
    expect(row).toContain("KeyValue hidden");
    expect(row).not.toContain("abc123");
    expect(row).not.toContain("def456");
  });

  it("shows a create with the new values only and without the bookkeeping of the record", async () => {
    show([
      entry({
        id: "1",
        kind: "create",
        changes: [
          { path: "/id", new: "r-1" },
          { path: "/createdAt", new: "2026-12-30T14:05:00Z" },
          { path: "/isDeleted", new: false },
          { path: "/title", new: "First" },
        ],
      }),
    ]);
    const [row] = await rows();
    expect(row).toContain("Created");
    expect(row).toContain("TitleFirst");
    expect(row).not.toContain("r-1");
    expect(row).not.toContain("isDeleted");
    expect(row).not.toContain("→");
  });

  it("shows the entries of lines as lines, the record's id left out", async () => {
    show([
      entry({
        id: "1",
        kind: "delete",
        parent: { type: "Sales.Order", id: "o-1" },
        changes: [
          { path: "/orderId", old: "o-1" },
          { path: "/description", old: "Bolts" },
        ],
      }),
    ]);
    const [row] = await rows();
    expect(row).toContain("Order line: Removed");
    expect(row).toContain("DescriptionBolts → empty");
    expect(row).not.toContain("o-1");
  });

  it("names an action and says when not all changes are listed", async () => {
    show([entry({ id: "1", kind: "action", action: "approve", changesTruncated: true })]);
    const [row] = await rows();
    expect(row).toContain("Action: approve");
    expect(row).toContain("Not all changes of this entry are listed.");
  });

  it("says that the newest change can be late and how far back it goes, and reads again on request", async () => {
    const list = show([]);
    expect(await screen.findByText("No changes are in the history.")).toBeTruthy();
    expect(screen.getByText(/can be some seconds late.*as far as the audit log is kept/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });
  });

  it("loads more pages", async () => {
    const list = vi.fn((cursor: string | undefined) =>
      Promise.resolve(
        cursor === undefined
          ? { items: [entry({ id: "1" })], nextCursor: "next" }
          : { items: [entry({ id: "2", kind: "create" })], nextCursor: null },
      ),
    );
    render(<RecordHistory list={list} fields={fields} />);
    fireEvent.click(await screen.findByRole("button", { name: "Load more" }));
    await waitFor(() => {
      expect(screen.getAllByRole("listitem")).toHaveLength(2);
    });
    expect(list.mock.calls[1]?.[0]).toBe("next");
    const [, second] = screen.getAllByRole("listitem");
    expect(second?.textContent).toContain("Created");
  });

  it("shows the problem of a failed read", async () => {
    render(<RecordHistory list={() => Promise.reject(new Error("no"))} fields={fields} />);
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
