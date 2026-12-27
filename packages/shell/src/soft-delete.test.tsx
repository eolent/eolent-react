// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@eolent/api-client";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ListPage } from "./list-page.tsx";
import { RecordSection } from "./record-section.tsx";
import {
  DeletedRecordNotice,
  DeletedScopeFilter,
  findDeleted,
  useDeletedRows,
  useDeletedScope,
  useSoftDeleteAccess,
} from "./soft-delete.tsx";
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

const withAccess = (permissions: readonly string[], children: ReactNode): ReactNode => (
  <AccessProvider access={createAccess({ tenantId: "t", permissions: [...permissions], features: {} })}>
    <ToastProvider>{children}</ToastProvider>
  </AccessProvider>
);

interface Note {
  readonly id: string;
  readonly title: string;
  readonly deletedAt?: string;
}
const note: Note = { id: "n1", title: "Alpha" };

const noop = (): void => undefined;

function RemovableNote(props: {
  readonly remove: () => Promise<unknown>;
  readonly restore: () => Promise<unknown>;
  readonly onChanged?: () => void;
  readonly onRemoved?: () => void;
  readonly success?: string | null;
}): ReactNode {
  return (
    <RecordSection<Note>
      load={() => Promise.resolve(note)}
      title={(record) => record.title}
      fields={[{ name: "title", label: "Title" }]}
      remove={{
        id: "remove",
        label: "Remove",
        run: props.remove,
        ask: { title: "Remove this note?", detail: "Sure?", confirmLabel: "Remove note" },
        success: props.success === undefined ? "Removed" : props.success,
        undo: { permission: "Notes.Notes.Restore", label: "Undo", run: props.restore },
      }}
      onChanged={props.onChanged ?? noop}
      onRemoved={props.onRemoved ?? noop}
    />
  );
}

describe("the Undo of a removal", () => {
  it("offers Undo without asking to a caller who may restore, and Undo restores and reads the list again", async () => {
    const remove = vi.fn(() => Promise.resolve(true));
    const restore = vi.fn(() => Promise.resolve({}));
    const onChanged = vi.fn();
    const onRemoved = vi.fn();
    render(
      withAccess(
        ["Notes.Notes.Restore"],
        <RemovableNote remove={remove} restore={restore} onChanged={onChanged} onRemoved={onRemoved} />,
      ),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => {
      expect(onRemoved).toHaveBeenCalled();
    });
    expect(remove).toHaveBeenCalledTimes(1);
    onChanged.mockClear();
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(restore).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText("Restored")).toBeTruthy();
    expect(onChanged).toHaveBeenCalled();
  });

  it("sends one restore however often Undo is pressed", async () => {
    let finish: () => void = () => undefined;
    const restore = vi.fn(
      () =>
        new Promise<unknown>((resolve) => {
          finish = () => {
            resolve({});
          };
        }),
    );
    render(
      withAccess(
        ["Notes.Notes.Restore"],
        <RemovableNote remove={() => Promise.resolve(true)} restore={restore} />,
      ),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    const undo = await screen.findByRole("button", { name: "Undo" });
    fireEvent.click(undo);
    fireEvent.click(undo);
    expect(restore).toHaveBeenCalledTimes(1);
    finish();
    expect(await screen.findByText("Restored")).toBeTruthy();
  });

  it("asks first when the removal has no toast to carry the Undo", async () => {
    const remove = vi.fn(() => Promise.resolve(true));
    render(
      withAccess(["Notes.Notes.Restore"], <RemovableNote remove={remove} restore={vi.fn()} success={null} />),
    );
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
  });

  it("asks first when no toast can carry the Undo (a section rendered outside a shell)", async () => {
    const remove = vi.fn(() => Promise.resolve(true));
    render(
      <AccessProvider
        access={createAccess({ tenantId: "t", permissions: ["Notes.Notes.Restore"], features: {} })}
      >
        <RemovableNote remove={remove} restore={vi.fn()} />
      </AccessProvider>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(remove).not.toHaveBeenCalled();
  });

  it("asks first and offers no Undo to a caller who may not restore", async () => {
    const remove = vi.fn(() => Promise.resolve(true));
    render(withAccess([], <RemovableNote remove={remove} restore={vi.fn()} />));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remove note" }));
    expect(await screen.findByText("Removed")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });
});

describe("the Deleted view", () => {
  function Probe(): ReactNode {
    const access = useSoftDeleteAccess("Notes.Notes");
    const [deleted, setDeleted] = useDeletedScope(access);
    return (
      <>
        <span data-testid="state">{deleted ? "deleted" : "live"}</span>
        {access.canSeeDeleted ? <DeletedScopeFilter value={deleted} onChange={setDeleted} /> : null}
      </>
    );
  }

  it("is offered to a holder of Restore or of Purge, and to nobody else", () => {
    for (const [permissions, shown] of [
      [["Notes.Notes.Restore"], true],
      [["Notes.Notes.Purge"], true],
      [["Notes.Notes.Read"], false],
    ] as const) {
      render(withAccess(permissions, <Probe />));
      expect(screen.queryByRole("group", { name: "Records" }) !== null).toBe(shown);
      cleanup();
    }
  });

  it("switches the scope on the choice", () => {
    render(withAccess(["Notes.Notes.Restore"], <Probe />));
    fireEvent.click(screen.getByRole("button", { name: "Deleted" }));
    expect(screen.getByTestId("state").textContent).toBe("deleted");
    fireEvent.click(screen.getByRole("button", { name: "Active" }));
    expect(screen.getByTestId("state").textContent).toBe("live");
  });

  function Deleted(props: {
    readonly restore: (row: Note) => Promise<unknown>;
    readonly purge: (row: Note) => Promise<unknown>;
    readonly load: () => Promise<{ items: Note[]; nextCursor: null }>;
  }): ReactNode {
    const access = useSoftDeleteAccess("Notes.Notes");
    const rows = useDeletedRows<Note>({ access, restore: props.restore, purge: props.purge });
    return (
      <ListPage<Note, never, never>
        title="Notes"
        sortable={[]}
        filterable={[]}
        base="/notes"
        deps={[rows.changes]}
        load={props.load}
        columns={[{ id: "title", header: "Title", cell: (row) => row.title }, ...rows.columns]}
        getRowId={(row) => row.id}
        empty={{ none: "None" }}
        dialogs={() => rows.dialog}
      />
    );
  }

  it("restores a row at once and reads the list again", async () => {
    const restore = vi.fn(() => Promise.resolve({}));
    const load = vi.fn(() =>
      Promise.resolve({ items: [{ ...note, deletedAt: "2026-12-01T10:00:00Z" }], nextCursor: null }),
    );
    render(withAccess(["Notes.Notes.Restore"], <Deleted restore={restore} purge={vi.fn()} load={load} />));
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(restore).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole("button", { name: "Purge" })).toBeNull();
  });

  it("purges only after a question, and a Purge holder has no Restore button", async () => {
    const purge = vi.fn(() => Promise.resolve(undefined));
    const load = vi.fn(() => Promise.resolve({ items: [note], nextCursor: null }));
    render(withAccess(["Notes.Notes.Purge"], <Deleted restore={vi.fn()} purge={purge} load={load} />));
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Purge" }));
    expect(purge).not.toHaveBeenCalled();
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Purge for good" }),
    );
    await waitFor(() => {
      expect(purge).toHaveBeenCalledTimes(1);
    });
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
  });
});

describe("the notice of a deleted record", () => {
  const notFound = new ApiError({
    type: "t",
    title: "Not found",
    status: 404,
    code: "Eolent.NotFound",
    traceId: "x",
  }).problem;

  function Opened(props: {
    readonly permissions: readonly string[];
    readonly find: () => Promise<{ deletedAt?: string } | undefined>;
    readonly restore?: () => Promise<unknown>;
    readonly purge?: () => Promise<unknown>;
  }): ReactNode {
    return withAccess(
      props.permissions,
      <RecordSection<Note>
        load={() => Promise.reject(new ApiError(notFound))}
        title={(record) => record.title}
        fields={[]}
        notFound={(problem, reload) => <Notice problem={problem} reload={reload} {...props} />}
      />,
    );
  }
  function Notice(props: {
    readonly permissions: readonly string[];
    readonly problem: typeof notFound;
    readonly reload: () => void;
    readonly find: () => Promise<{ deletedAt?: string } | undefined>;
    readonly restore?: (() => Promise<unknown>) | undefined;
    readonly purge?: (() => Promise<unknown>) | undefined;
  }): ReactNode {
    const access = useSoftDeleteAccess("Notes.Notes");
    return (
      <DeletedRecordNotice
        problem={props.problem}
        access={access}
        find={props.find}
        restore={props.restore ?? (() => Promise.resolve({}))}
        purge={props.purge ?? (() => Promise.resolve(undefined))}
        onRestored={props.reload}
        onPurged={() => undefined}
      />
    );
  }

  it("shows a banner with Restore to a holder of Restore, and Restore calls the operation", async () => {
    const restore = vi.fn(() => Promise.resolve({}));
    render(
      <Opened
        permissions={["Notes.Notes.Restore"]}
        find={() => Promise.resolve({ deletedAt: "2026-12-01T10:00:00Z" })}
        restore={restore}
      />,
    );
    expect(await screen.findByText("This record was deleted")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Purge" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(restore).toHaveBeenCalledTimes(1);
    });
  });

  it("shows the plain not found, and looks nowhere, to a caller who holds neither", async () => {
    const find = vi.fn(() => Promise.resolve({}));
    render(<Opened permissions={["Notes.Notes.Read"]} find={find} />);
    expect(await screen.findByText("Not found")).toBeTruthy();
    expect(find).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Restore" })).toBeNull();
  });

  it("shows the plain not found when the record is not among the deleted ones", async () => {
    render(<Opened permissions={["Notes.Notes.Restore"]} find={() => Promise.resolve(undefined)} />);
    expect(await screen.findByText("Not found")).toBeTruthy();
    expect(screen.queryByText("This record was deleted")).toBeNull();
  });
});

describe("findDeleted", () => {
  it("reads pages until the record is found, and stops at the last page or the limit", async () => {
    const loadPage = vi.fn((cursor: string | undefined) =>
      Promise.resolve(
        cursor === undefined
          ? { items: [{ id: "a" }], nextCursor: "second" }
          : { items: [{ id: "b" }], nextCursor: null },
      ),
    );
    const signal = new AbortController().signal;
    expect(await findDeleted("b", loadPage, signal)).toEqual({ id: "b" });
    expect(loadPage).toHaveBeenCalledTimes(2);
    expect(await findDeleted("zzz", loadPage, signal)).toBeUndefined();
    const endless = vi.fn(() => Promise.resolve({ items: [] as { id: string }[], nextCursor: "more" }));
    expect(await findDeleted("x", endless, signal, 3)).toBeUndefined();
    expect(endless).toHaveBeenCalledTimes(3);
  });
});
