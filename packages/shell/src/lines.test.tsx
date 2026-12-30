// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { ApiError } from "@eolent/api-client";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FieldSpec, Values } from "./forms.tsx";
import type { LineDraft } from "./lines.tsx";
import { RecordSection } from "./record-section.tsx";
import type { RecordLines } from "./record-section.tsx";

interface Line {
  readonly id: string;
  readonly description: string;
  readonly quantity: number;
  readonly amount: number;
}

interface Order {
  readonly id: string;
  readonly title: string;
  readonly total: number;
  readonly lines: readonly Line[];
  readonly version: string;
}

const order: Order = {
  id: "o1",
  title: "First",
  total: 30,
  version: "v1",
  lines: [
    { id: "a", description: "Paper", quantity: 1, amount: 10 },
    { id: "b", description: "Ink", quantity: 2, amount: 20 },
  ],
};

const fields: readonly FieldSpec[] = [{ name: "title", label: "Title", required: true }];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(window, "matchMedia");
});

const settle = async (milliseconds = 0): Promise<void> => {
  await act(() => vi.advanceTimersByTimeAsync(milliseconds));
};

type Save = (
  record: Order,
  changes: Readonly<Record<string, string | null>>,
  lines?: readonly LineDraft[],
) => Promise<unknown>;
type Preview = (
  record: Order,
  values: Values,
  lines: readonly LineDraft[],
  signal: AbortSignal,
) => Promise<object>;

async function open(edit = true) {
  const save = vi.fn<Save>(() => Promise.resolve(order));
  const preview = vi.fn<Preview>((_record, _values, lines) =>
    Promise.resolve({
      total: 99,
      lines: lines.map((line) =>
        line.values.quantity === "" ? {} : { amount: Number(line.values.quantity) * 11 },
      ),
    }),
  );
  const lines: RecordLines<Order> = {
    title: "Lines",
    specs: [
      { name: "description", label: "Description", required: true },
      { name: "quantity", label: "Quantity", type: "decimal", required: true, display: "number" },
    ],
    computed: [{ name: "amount", label: "Amount", type: "decimal", display: "number", decimals: 2 }],
    totals: [{ name: "total", label: "Total", type: "decimal", display: "number", decimals: 2 }],
    preview,
  };
  render(
    <AccessProvider access={createAccess({ tenantId: "t", permissions: ["Orders.Update"], features: {} })}>
      <RecordSection<Order>
        load={() => Promise.resolve(order)}
        title={(record) => record.title}
        fields={fields}
        update={{ permission: "Orders.Update", save }}
        lines={lines}
      />
    </AccessProvider>,
  );
  await settle();
  if (edit) {
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  }
  return { save, preview };
}

const box = (name: string): HTMLInputElement => screen.getByRole<HTMLInputElement>("textbox", { name });
const type = (name: string, value: string): void => {
  fireEvent.change(box(name), { target: { value } });
};
const press = (name: string, key: string, more: object = {}): boolean => {
  const target = box(name);
  act(() => {
    target.focus();
  });
  return fireEvent.keyDown(target, { key, ...more });
};
const save = async (): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await settle();
};

describe("lines in the read view", () => {
  it("are a named table with the computed amounts and the total", async () => {
    await open(false);
    const table = screen.getByRole("table", { name: "Lines" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByRole("columnheader", { name: "Amount" })).toBeDefined();
    expect(within(table).getByRole("cell", { name: "20.00" })).toBeDefined();
    // A column of numbers lines up on the end, heading and values alike.
    for (const name of ["Quantity", "Amount"]) {
      expect(within(table).getByRole("columnheader", { name }).className).toContain("text-right");
    }
    expect(within(table).getByRole("cell", { name: "20.00" }).className).toContain("text-right");
    expect(screen.getByText("Total")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("the editor of the lines", () => {
  it("names every field by its column and line", async () => {
    await open();
    expect(box("Description, line 1").value).toBe("Paper");
    expect(box("Quantity, line 2").value).toBe("2");
    expect(screen.getByRole("button", { name: "Remove line 2" })).toBeDefined();
  });

  it("tells the keys as the keyboard of the system names them", async () => {
    await open();
    expect(screen.getByText(/Ctrl\+Shift\+Backspace: remove the line\. Ctrl\+Enter: save/)).toBeDefined();

    cleanup();
    vi.spyOn(window.navigator, "platform", "get").mockReturnValue("MacIntel");
    await open();
    expect(screen.getByText(/⌃⇧⌫: remove the line\. ⌘⏎: save/)).toBeDefined();
    vi.restoreAllMocks();
  });

  it("asks the preview 400 ms after the last key and shows its answer, computing nothing itself", async () => {
    const { preview } = await open();
    await settle(1000);
    expect(preview).not.toHaveBeenCalled();
    type("Quantity, line 1", "3");
    await settle(300);
    type("Quantity, line 1", "4");
    await settle(300);
    expect(preview).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("being updated");
    await settle(100);
    expect(preview).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("cell", { name: "44.00" })).toBeDefined();
    expect(screen.getByText("99.00")).toBeDefined();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("cancels an older preview when the input changes, and leaves a value the field refuses out", async () => {
    const { preview } = await open();
    const signals: AbortSignal[] = [];
    preview.mockImplementation((_record, _values, _lines, signal) => {
      signals.push(signal);
      return new Promise(() => undefined);
    });
    type("Quantity, line 1", "3");
    await settle(400);
    type("Quantity, line 1", "3x");
    await settle(400);
    expect(signals).toHaveLength(2);
    expect(signals[0]?.aborted).toBe(true);
    expect(preview.mock.calls[1]?.[2][0]?.values.quantity).toBe("");
  });

  it("says when the amounts cannot be computed", async () => {
    const { preview } = await open();
    preview.mockImplementation(() => Promise.reject(new Error("offline")));
    type("Quantity, line 1", "3");
    await settle(400);
    expect(screen.getByRole("status").textContent).toContain("cannot be computed");
  });

  it("saves the whole set of lines, without the removed and the blank ones, and only when they changed", async () => {
    const { save: saved } = await open();
    type("Title", "Second");
    await save();
    expect(saved.mock.calls[0]?.[1]).toEqual({ title: "Second" });
    expect(saved.mock.calls[0]?.[2]).toBeUndefined();

    cleanup();
    const again = await open();
    fireEvent.click(screen.getByRole("button", { name: "Remove line 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Add line" }));
    fireEvent.click(screen.getByRole("button", { name: "Add line" }));
    type("Description, line 2", "Pens");
    type("Quantity, line 2", "5");
    await save();
    expect(again.save.mock.calls[0]?.[2]).toEqual([
      { id: "b", values: { description: "Ink", quantity: "2" } },
      { values: { description: "Pens", quantity: "5" } },
    ]);
  });

  it("keeps a removed line with an undo until the save", async () => {
    await open();
    fireEvent.click(screen.getByRole("button", { name: "Remove line 1" }));
    expect(screen.getByText("Removed: Paper")).toBeDefined();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(false);
    expect(box("Description, line 1").value).toBe("Ink");
    fireEvent.click(screen.getByRole("button", { name: "Undo removing Paper" }));
    expect(box("Description, line 1").value).toBe("Paper");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Save" }).disabled).toBe(true);
  });

  it("moves down with Enter and adds a line on the last one, removes with Ctrl+Shift+Backspace, puts a field back with Escape", async () => {
    const { save: saved } = await open();
    expect(press("Quantity, line 1", "Enter")).toBe(false);
    expect(document.activeElement).toBe(box("Quantity, line 2"));
    press("Quantity, line 2", "Enter");
    expect(document.activeElement).toBe(box("Quantity, line 3"));
    expect(saved).not.toHaveBeenCalled();

    act(() => {
      box("Quantity, line 2").focus();
    });
    fireEvent.change(box("Quantity, line 2"), { target: { value: "7" } });
    expect(fireEvent.keyDown(box("Quantity, line 2"), { key: "Escape" })).toBe(false);
    expect(box("Quantity, line 2").value).toBe("2");
    // Nothing to put back: the key is left to what is around.
    expect(fireEvent.keyDown(box("Quantity, line 2"), { key: "Escape" })).toBe(true);

    press("Description, line 1", "Backspace", { ctrlKey: true, shiftKey: true });
    expect(screen.getByText("Removed: Paper")).toBeDefined();
    expect(document.activeElement).toBe(box("Description, line 1"));
    expect(box("Description, line 1").value).toBe("Ink");
  });

  it("saves with Ctrl+Enter and with Cmd+Enter", async () => {
    const { save: saved } = await open();
    type("Quantity, line 1", "3");
    press("Quantity, line 1", "Enter", { ctrlKey: true });
    await settle();
    expect(saved).toHaveBeenCalledTimes(1);

    cleanup();
    const again = await open();
    type("Title", "Second");
    press("Title", "Enter", { metaKey: true });
    await settle();
    expect(again.save).toHaveBeenCalledTimes(1);
  });

  it("marks a wrong field before anything is sent and gives it the focus", async () => {
    const { save: saved } = await open();
    type("Quantity, line 2", "many");
    await save();
    expect(saved).not.toHaveBeenCalled();
    expect(box("Quantity, line 2").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(box("Quantity, line 2"));
    type("Quantity, line 2", "3");
    expect(box("Quantity, line 2").getAttribute("aria-invalid")).toBeNull();
  });

  it("shows a refusal of the server at the line that was sent, also after a line above it was removed", async () => {
    const { save: saved } = await open();
    saved.mockImplementation(() =>
      Promise.reject(
        new ApiError({
          type: "t",
          title: "Invalid",
          status: 400,
          code: "Eolent.Validation",
          traceId: "x",
          errors: [
            { pointer: "/lines/0/quantity", code: "c", detail: "Too many" },
            { pointer: "/lines/0", code: "r", detail: "Out of range" },
          ] as never,
        }),
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove line 1" }));
    await save();
    expect(screen.getAllByRole("alert").map((alert) => alert.textContent)).toEqual([
      "Line 1: Out of range",
      "Too many",
    ]);
    expect(box("Quantity, line 1").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(box("Quantity, line 1"));
    // The refused line stays marked when the removed one comes back above it.
    fireEvent.click(screen.getByRole("button", { name: "Undo removing Paper" }));
    expect(box("Quantity, line 2").getAttribute("aria-invalid")).toBe("true");
    expect(box("Quantity, line 1").getAttribute("aria-invalid")).toBeNull();
  });

  it("keeps what was typed when somebody else saved first (412), and reloads only when asked", async () => {
    const { save: saved } = await open();
    saved.mockImplementation(() =>
      Promise.reject(
        new ApiError({
          type: "t",
          title: "Changed",
          status: 412,
          code: "Eolent.PreconditionFailed",
          traceId: "x",
        }),
      ),
    );
    type("Quantity, line 1", "3");
    await save();
    expect(screen.getByRole("button", { name: "Load the current version" })).toBeDefined();
    expect(box("Quantity, line 1").value).toBe("3");
  });

  it("is a named group per line on a narrow screen, with the labels shown", async () => {
    window.matchMedia = vi.fn(() => ({
      matches: true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as unknown as typeof window.matchMedia;
    await open();
    expect(screen.queryByRole("table")).toBeNull();
    const second = screen.getByRole("group", { name: "Line 2" });
    expect(within(second).getByRole<HTMLInputElement>("textbox", { name: "Quantity, line 2" }).value).toBe(
      "2",
    );
    expect(within(second).getByRole("button", { name: "Remove line 2" }).tabIndex).toBe(0);
    // A phone has no keyboard to tell about.
    expect(screen.queryByText(/remove the line/)).toBeNull();
  });
});
