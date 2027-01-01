// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { useBulkAccess } from "./list-bulk.tsx";
import type { BulkAnswer, BulkDescription, BulkItem } from "./list-bulk.tsx";
import { ListPage } from "./list-page.tsx";
import { ToastProvider } from "./toast.tsx";

beforeAll(() => {
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(cleanup);

interface Note {
  readonly id: string;
  readonly title: string;
  readonly version: string;
}

const notes: readonly Note[] = [
  { id: "a", title: "Alpha", version: "1" },
  { id: "b", title: "Beta", version: "2" },
];

const all = ["Delete", "DeleteMany", "Update", "ChangeMany", "Restore"].map((p) => `Notes.Notes.${p}`);

const done = (items: readonly BulkItem[]): BulkAnswer => ({
  changed: items.length,
  items: items.map((i) => ({ id: i.id, version: `${i.version}0` })),
  errors: [],
});

function calls() {
  return {
    deleteMany: vi.fn((items: readonly BulkItem[]) => Promise.resolve(done(items))),
    restoreMany: vi.fn((items: readonly BulkItem[]) => Promise.resolve(done(items))),
    change: vi.fn<(items: readonly BulkItem[], name: string, value: string) => Promise<BulkAnswer>>((items) =>
      Promise.resolve(done(items)),
    ),
    load: vi.fn(() => Promise.resolve({ items: notes, nextCursor: null })),
  };
}

function Screen(props: { readonly c: ReturnType<typeof calls>; readonly deleted?: boolean }): ReactNode {
  const access = useBulkAccess("Notes.Notes");
  const bulk: BulkDescription<Note> = {
    access,
    nameOf: (note) => note.title,
    versionOf: (note) => note.version,
    deleted: props.deleted === true,
    deleteMany: props.c.deleteMany,
    restoreMany: props.c.restoreMany,
    change: {
      fields: [
        { name: "title", label: "Title", required: true },
        { name: "note", label: "Note" },
        { name: "paid", label: "Paid", type: "checkbox" },
      ],
      run: props.c.change,
    },
  };
  return (
    <ListPage<Note, never, never>
      title="Notes"
      base="/notes"
      sortable={[]}
      filterable={[]}
      load={props.c.load}
      getRowId={(note) => note.id}
      columns={[{ id: "title", header: "Title", cell: (note) => note.title }]}
      empty={{ none: "No notes" }}
      bulk={bulk}
    />
  );
}

const show = (c: ReturnType<typeof calls>, permissions: readonly string[] = all, deleted = false): void => {
  render(
    <AccessProvider access={createAccess({ tenantId: "t", permissions: [...permissions], features: {} })}>
      <ToastProvider>
        <Screen c={c} deleted={deleted} />
      </ToastProvider>
    </AccessProvider>,
  );
};

const pick = async (name: string): Promise<void> => {
  fireEvent.click(await screen.findByRole("checkbox", { name: `Select ${name}` }));
};

const click = (name: string | RegExp): void => {
  fireEvent.click(screen.getByRole("button", { name }));
};

// The button of the open dialog, which has the same words as one of the page.
const confirm = (name: string): void => {
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));
};

describe("several records in a list page", () => {
  it("shows nothing to a person without the permission for many or for one", async () => {
    show(calls(), ["Notes.Notes.Delete", "Notes.Notes.ChangeMany"]);
    await screen.findByText("Alpha");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Select all" })).toBeNull();
  });

  it("offers only what the permissions allow", async () => {
    show(calls(), ["Notes.Notes.Delete", "Notes.Notes.DeleteMany"]);
    await pick("Alpha");
    expect(screen.getByRole("button", { name: "Delete" })).toBeDefined();
    expect(screen.queryByRole("button", { name: "Change…" })).toBeNull();
  });

  it("asks with the count before it deletes, sends the versions and offers Undo", async () => {
    const c = calls();
    show(c);
    await screen.findByText("Alpha");
    click("Select all");
    screen.getByText("2 selected");
    click("Delete");
    screen.getByText("Delete 2 records?");
    expect(c.deleteMany).not.toHaveBeenCalled();
    confirm("Delete");
    await screen.findByText("2 records deleted");
    expect(c.deleteMany).toHaveBeenCalledWith([
      { id: "a", version: "1" },
      { id: "b", version: "2" },
    ]);
    await waitFor(() => {
      expect(c.load).toHaveBeenCalledTimes(2);
    });
    click("Undo");
    await screen.findByText("Restored");
    expect(c.restoreMany).toHaveBeenCalledWith([
      { id: "a", version: "10" },
      { id: "b", version: "20" },
    ]);
  });

  it("offers no Undo when the answer lacks a version", async () => {
    const c = calls();
    c.deleteMany.mockResolvedValueOnce({
      changed: 2,
      items: [{ id: "a", version: "10" }, { id: "b" }],
      errors: [],
    });
    show(c);
    await screen.findByText("Alpha");
    click("Select all");
    click("Delete");
    confirm("Delete");
    await screen.findByText("2 records deleted");
    expect(screen.queryByText("Undo")).toBeNull();
  });

  it("names every wrong record of a refused request and lets them be left out", async () => {
    const c = calls();
    c.deleteMany.mockResolvedValueOnce({
      changed: 0,
      items: [],
      errors: [{ row: 2, id: "b", code: "Eolent.PreconditionFailed" }],
    });
    show(c);
    await screen.findByText("Alpha");
    click("Select all");
    click("Delete");
    confirm("Delete");
    const report = await screen.findByRole("alert");
    expect(report.textContent).toContain("Nothing was changed");
    expect(report.textContent).toContain("Not done: 1 record of 2.");
    expect(report.textContent).toContain("Beta: Someone else has changed it since you saw it.");
    expect(report.textContent).not.toContain("its own page");
    // The version moved, so the list is read again.
    await waitFor(() => {
      expect(c.load).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByText("2 selected")).toBeDefined();
    });
    click("Unselect these");
    screen.getByText("1 selected");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("changes one field of every chosen record after a question, with the field and the reason of an error", async () => {
    const c = calls();
    c.change.mockResolvedValueOnce({
      changed: 0,
      items: [],
      errors: [{ row: 1, id: "a", code: "Sales.Locked", field: "note", detail: "The record is locked." }],
    });
    show(c);
    await pick("Alpha");
    click("Change…");
    fireEvent.change(screen.getByRole("combobox", { name: "Field" }), { target: { value: "note" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: "seen" } });
    confirm("Change 1 record");
    screen.getByText("Change 1 record?");
    expect(c.change).not.toHaveBeenCalled();
    confirm("Change 1 record");
    const report = await screen.findByRole("alert");
    expect(c.change).toHaveBeenCalledWith([{ id: "a", version: "1" }], "note", "seen");
    expect(report.textContent).toContain("Alpha: Note: The record is locked.");
    // It may be a warning, which is never confirmed for several records.
    expect(report.textContent).toContain("do the same on its page");
  });

  it("sends no for a checkbox that is left unchecked, not an empty value", async () => {
    const c = calls();
    show(c);
    await pick("Alpha");
    click("Change…");
    fireEvent.change(screen.getByRole("combobox", { name: "Field" }), { target: { value: "paid" } });
    confirm("Change 1 record");
    screen.getByText("“Paid” gets the same value in each. If one cannot be changed, none is.");
    confirm("Change 1 record");
    await screen.findByText("1 record changed");
    expect(c.change).toHaveBeenCalledWith([{ id: "a", version: "1" }], "paid", "false");
  });

  it("does not send a required field empty", async () => {
    const c = calls();
    show(c);
    await pick("Alpha");
    click("Change…");
    confirm("Change 1 record");
    expect(screen.queryByText("Change 1 record?")).toBeNull();
  });

  it("offers only Restore in the Deleted view", async () => {
    const c = calls();
    show(c, all, true);
    await pick("Beta");
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change…" })).toBeNull();
    click("Restore");
    screen.getByText("Restore 1 record?");
    confirm("Restore");
    await screen.findByText("1 record restored");
    expect(c.restoreMany).toHaveBeenCalledWith([{ id: "b", version: "2" }]);
  });
});
