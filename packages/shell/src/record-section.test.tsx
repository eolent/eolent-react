// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@eolent/api-client";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { FieldSpec } from "./forms.tsx";
import { RecordSection } from "./record-section.tsx";
import type { RecordSectionProps } from "./record-section.tsx";

beforeAll(() => {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

interface Thing {
  readonly id: string;
  readonly name: string;
  readonly note: string | null;
  readonly state: string;
  readonly version: string;
}

const thing = (patch: Partial<Thing> = {}): Thing => ({
  id: "t1",
  name: "Alpha",
  note: "first",
  state: "running",
  version: "v1",
  ...patch,
});

const fields: readonly FieldSpec[] = [
  { name: "id", label: "Id", display: "code", readOnly: true },
  { name: "name", label: "Name", required: true },
  { name: "note", label: "Note" },
  {
    name: "state",
    label: "State",
    display: "badge",
    readOnly: true,
    options: [
      { value: "running", label: "Running" },
      { value: "deploying", label: "Deploying" },
    ],
  },
];

function stale(): ApiError {
  return new ApiError({
    type: "t",
    title: "Changed",
    status: 412,
    code: "Eolent.PreconditionFailed",
    traceId: "x",
  });
}

function setup(
  props: Partial<RecordSectionProps<Thing>> & { readonly permissions?: readonly string[] } = {},
) {
  const load = vi.fn(() => Promise.resolve(thing()));
  const save = vi.fn<(record: Thing, changes: Readonly<Record<string, string | null>>) => Promise<Thing>>(
    () => Promise.resolve(thing({ version: "v2" })),
  );
  const onChanged = vi.fn();
  const { permissions = ["Things.Update", "Things.Delete", "Things.Parts.Read"], ...rest } = props;
  const view = (extra: Partial<RecordSectionProps<Thing>> = {}): ReactNode => (
    <AccessProvider access={createAccess({ tenantId: "t", permissions: [...permissions], features: {} })}>
      <RecordSection<Thing>
        load={load}
        title={(record) => record.name}
        fields={fields}
        stateField="state"
        update={{ permission: "Things.Update", save }}
        onChanged={onChanged}
        {...rest}
        {...extra}
      />
    </AccessProvider>
  );
  const rendered = render(view());
  return { load, save, onChanged, rendered, view };
}

describe("RecordSection", () => {
  it("says that changes of the other application are not shown, in the read view and the form, only when externalChanges is set", async () => {
    const notice = "Changes made in the other application are not shown until the record is loaded again.";
    setup();
    await screen.findByRole("region");
    expect(screen.queryByText(notice)).toBeNull();
    cleanup();
    setup({ externalChanges: true });
    await screen.findByRole("region");
    expect(screen.getByText(notice)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByText(notice)).toBeTruthy();
  });

  it("opens as a read view named by the record, with its state as a badge in the header and not among the fields", async () => {
    setup({ onClose: vi.fn() });
    const region = await screen.findByRole("region", { name: "Alpha Running" });
    expect(within(region).getByRole("heading", { level: 2 }).textContent).toBe("Alpha Running");
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Id", "Name", "Note"]);
    const buttons = within(region)
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(buttons).toEqual(expect.arrayContaining(["Edit", "Close"]));
  });

  it("builds the fields from the record when they are a function, for the read view, the badge and the form", async () => {
    const of = (record: Thing): readonly FieldSpec[] =>
      record.state === "running" ? fields : fields.filter((spec) => spec.name !== "note");
    setup({ fields: of });
    await screen.findByRole("region", { name: "Alpha Running" });
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Id", "Name", "Note"]);
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByLabelText("Note")).toBeTruthy();
    cleanup();
    setup({ fields: of, load: () => Promise.resolve(thing({ state: "stopped" })) });
    await screen.findByRole("region");
    expect(screen.getAllByRole("term").map((term) => term.textContent)).toEqual(["Id", "Name"]);
  });

  it("gives each action an idempotency key of its own, kept for a retry and renewed after a success", async () => {
    const keys: string[] = [];
    let fail = true;
    const deploy = vi.fn((...[, key]: readonly [Thing, string]) => {
      keys.push(key);
      return fail ? Promise.reject(new Error("down")) : Promise.resolve({});
    });
    const other = vi.fn<(record: Thing, key: string) => Promise<object>>(() => Promise.resolve({}));
    setup({
      actions: [
        { id: "deploy", label: "Deploy", run: deploy },
        { id: "other", label: "Other", run: other },
      ],
    });
    const press = async (name: string, mock: { readonly mock: { readonly calls: readonly unknown[] } }) => {
      const before = mock.mock.calls.length;
      await waitFor(() => {
        expect(screen.getByRole("button", { name }).hasAttribute("disabled")).toBe(false);
      });
      fireEvent.click(screen.getByRole("button", { name }));
      await waitFor(() => {
        expect(mock.mock.calls).toHaveLength(before + 1);
      });
    };
    await screen.findByRole("region");
    await press("Deploy", deploy);
    await press("Other", other);
    fail = false;
    await press("Deploy", deploy);
    await press("Deploy", deploy);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
    expect(other.mock.calls[0]?.[1]).not.toBe(keys[0]);
  });

  it("draws a field with a picker as that picker in the form, saves what it chose", async () => {
    const save = vi.fn((_record: Thing, changes: Readonly<Record<string, string | null>>) =>
      Promise.resolve(changes),
    );
    setup({
      load: () => Promise.resolve({ ...thing(), ownerId: "u1", ownerName: "Ann Example" }),
      fields: [
        ...fields,
        {
          name: "ownerId",
          label: "Owner",
          display: "record",
          recordBase: "/people",
          labelField: "ownerName",
          picker: (field) => (
            <button
              id={field.id}
              onClick={() => {
                field.onChange("u2");
              }}
            >
              {`${field.label}: ${field.value}`}
            </button>
          ),
        },
      ],
      update: { permission: "Things.Update", save },
    });
    expect(await screen.findByRole("link", { name: "Ann Example" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.click(screen.getByRole("button", { name: "Owner: u1" }));
    expect(screen.getByRole("button", { name: "Owner: u2" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(save.mock.calls[0]?.[1]).toEqual({ ownerId: "u2" });
    });
  });

  it("leaves a read-only state out of the form too: the badge in the header shows it", async () => {
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(screen.queryByRole("group", { name: "State" })).toBeNull();
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Alpha Running");
    expect(screen.getByLabelText("Name")).toBeTruthy();
  });

  it("puts the record's own actions first, then Edit, then the destructive action, then Close", async () => {
    setup({
      actions: [{ id: "deploy", label: "Deploy", run: () => Promise.resolve({}) }],
      remove: { id: "delete", label: "Delete", permission: "Things.Delete", run: () => Promise.resolve({}) },
      onClose: vi.fn(),
    });
    await screen.findByRole("region");
    const labels = screen
      .getAllByRole("button")
      .map((button) => button.textContent)
      .filter((label) => label !== "Copy Id");
    expect(labels).toEqual(["Deploy", "Edit", "Delete", "Close"]);
  });

  it("shows no Edit, no destructive action and no related part without their permissions", async () => {
    setup({
      permissions: [],
      remove: { id: "delete", label: "Delete", permission: "Things.Delete", run: () => Promise.resolve({}) },
      related: [
        { id: "parts", title: "Parts", permission: "Things.Parts.Read", render: () => <p>parts list</p> },
      ],
    });
    await screen.findByRole("region");
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(screen.queryByText("parts list")).toBeNull();
  });

  it("shows a related part under the fields as a section of its own", async () => {
    setup({
      related: [
        { id: "parts", title: "Parts", permission: "Things.Parts.Read", render: () => <p>parts list</p> },
      ],
    });
    const part = await screen.findByRole("region", { name: "Parts" });
    expect(within(part).getByRole("heading", { level: 3 })).toBeTruthy();
    expect(within(part).getByText("parts list")).toBeTruthy();
  });

  it("does not frame a related part without a title: its content is a section of its own", async () => {
    setup({
      related: [{ id: "parts", permission: "Things.Parts.Read", render: () => <p>parts list</p> }],
    });
    expect(await screen.findByText("parts list")).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
  });

  it("edits in place: the changed fields only, then back to the read view and onChanged", async () => {
    const { save, onChanged, load } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    // A read-only field stays text in the form.
    expect(screen.getAllByRole("textbox").map((box) => box.id)).toEqual(["record-name", "record-note"]);
    const save1 = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
    expect(save1.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Note/), { target: { value: "" } });
    fireEvent.click(save1);
    await waitFor(() => {
      expect(save).toHaveBeenCalledTimes(1);
    });
    expect(save.mock.calls[0]?.[1]).toEqual({ note: null });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shows a read-only field in the form as the read view does, not as the raw value", async () => {
    setup({
      fields: [
        ...fields,
        { name: "createdAt", label: "Created", display: "datetime", readOnly: true },
        { name: "size", label: "Size", display: "number", readOnly: true },
        { name: "tags", label: "Tags", readOnly: true },
      ],
      load: () =>
        Promise.resolve({ ...thing(), createdAt: "2026-11-01T10:00:00Z", size: 12345.5, tags: ["a", "b"] }),
    });
    const read = (await screen.findByText("Created")).nextElementSibling?.textContent ?? "";
    expect(read).toContain("2026");
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("group", { name: "Created" }).textContent).toBe(read);
    expect(screen.getByRole("group", { name: "Size" }).textContent).toBe("12,345.5");
    expect(screen.getByRole("group", { name: "Tags" }).textContent).toBe("a, b");
    expect(screen.queryByText("2026-11-01T10:00:00Z")).toBeNull();
  });

  it("sends one save however often Save is pressed, and disables Cancel meanwhile", async () => {
    let finish: (value: Thing) => void = () => undefined;
    const save = vi.fn(
      () =>
        new Promise<Thing>((resolve) => {
          finish = resolve;
        }),
    );
    setup({ update: { permission: "Things.Update", save } });
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Beta" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Cancel" }).disabled).toBe(true);
    await act(async () => {
      finish(thing({ name: "Beta", version: "v2" }));
      await Promise.resolve();
    });
  });

  it("checks the rules of a changed field before sending", async () => {
    const { save } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This field is required.")).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it("shows the backend's field errors at their fields", async () => {
    const save = vi.fn(() =>
      Promise.reject(
        new ApiError({
          type: "t",
          title: "Request is not valid",
          status: 400,
          code: "Eolent.Validation",
          traceId: "x",
          // The generated type of a violation is a free object.
          errors: [
            { pointer: "/name", code: "Name.Taken", detail: "That name is taken." },
          ] as unknown as Record<string, never>[],
        }),
      ),
    );
    setup({ update: { permission: "Things.Update", save } });
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Beta" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("That name is taken.")).toBeTruthy();
    expect(screen.getByLabelText(/Name/).getAttribute("aria-invalid")).toBe("true");
  });

  it("Cancel drops what was typed and returns to the read view", async () => {
    const { save } = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Beta" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryAllByRole("textbox")).toHaveLength(0);
    expect(screen.getByText("Alpha", { selector: "dd" })).toBeTruthy();
    expect(save).not.toHaveBeenCalled();
  });

  it("on a 412 keeps what was typed, reads nothing until asked, and loads the current version only after the user agrees", async () => {
    const save = vi.fn(() => Promise.reject(stale()));
    const { load } = setup({ update: { permission: "Things.Update", save } });
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: "Beta" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This record changed meanwhile")).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(/Name/).value).toBe("Beta");
    expect(load).toHaveBeenCalledTimes(1);
    load.mockImplementation(() => Promise.resolve(thing({ name: "Gamma", version: "v3" })));
    fireEvent.click(screen.getByRole("button", { name: "Load the current version" }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText<HTMLInputElement>(/Name/).value).toBe("Beta");
    fireEvent.click(screen.getByRole("button", { name: "Load the current version" }));
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", { name: "Discard and load" }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>(/Name/).value).toBe("Gamma");
    });
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("This record changed meanwhile")).toBeNull();
  });

  it("asks before the destructive action and calls onRemoved, without reading the record again", async () => {
    const remove = vi.fn(() => Promise.resolve({}));
    const onRemoved = vi.fn();
    const { load, onChanged } = setup({
      remove: {
        id: "delete",
        label: "Delete",
        permission: "Things.Delete",
        run: remove,
        ask: (record) => ({
          title: `Delete ${record.name}?`,
          detail: "It cannot be undone.",
          confirmLabel: "Delete",
        }),
      },
      onRemoved,
    });
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    expect(remove).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("dialog");
    // The question is built from the loaded record.
    expect(within(dialog).getByText("Delete Alpha?")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(onRemoved).toHaveBeenCalledTimes(1);
    });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("runs an own action once, reloads and calls onChanged and its then", async () => {
    const run = vi.fn(() => Promise.resolve({ started: true }));
    const then = vi.fn();
    const { load, onChanged } = setup({
      actions: [{ id: "deploy", label: "Deploy", run, then, shown: (record) => record.state === "running" }],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Deploy" }));
    await waitFor(() => {
      expect(then).toHaveBeenCalledWith({ started: true }, expect.objectContaining({ id: "t1" }));
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(onChanged).toHaveBeenCalledTimes(1);
    // The second read starts in an effect after the action, so it is waited for.
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
  });

  it("reads the record again and calls onChanged when a related part changed it", async () => {
    const { load, onChanged } = setup({
      related: [
        {
          id: "parts",
          title: "Parts",
          permission: "Things.Parts.Read",
          render: (_record, changed) => <button onClick={changed}>Tick</button>,
        },
      ],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Tick" }));
    await waitFor(() => {
      expect(load).toHaveBeenCalledTimes(2);
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it("offers nothing that reads the record again while the form is open, so what was typed stays", async () => {
    setup({
      actions: [{ id: "deploy", label: "Deploy", run: vi.fn() }],
      related: [{ id: "parts", title: "Parts", permission: "Things.Parts.Read", render: () => "wheel" }],
    });
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Deploy" }).disabled).toBe(true);
    expect(screen.queryByRole("region", { name: "Parts" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Deploy" }).disabled).toBe(false);
    expect(screen.getByRole("region", { name: "Parts" })).toBeTruthy();
  });

  it("keeps what was typed when a related part's call, or a read under way, ends after Edit was pressed", async () => {
    let tick: () => void = () => undefined;
    const answers: ((record: Thing) => void)[] = [];
    const load = vi.fn(
      () =>
        new Promise<Thing>((resolve) => {
          answers.push(resolve);
        }),
    );
    const answer = async (index: number, version: string): Promise<void> => {
      await waitFor(() => {
        expect(answers.length).toBeGreaterThan(index);
      });
      await act(async () => {
        answers[index]?.(thing({ version, name: `Name of ${version}` }));
        await Promise.resolve();
      });
    };
    const { onChanged } = setup({
      load,
      related: [
        {
          id: "parts",
          title: "Parts",
          permission: "Things.Parts.Read",
          render: (_record, changed) => {
            tick = changed;
            return "wheel";
          },
        },
      ],
    });
    await answer(0, "v1");
    const pending = tick;
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Typed" } });
    // The part's call ends now: the record is read again, under the open form.
    act(pending);
    await answer(1, "v2");
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("Typed");
    // Closing the form shows what was read meanwhile.
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("heading", { level: 2 }).textContent).toContain("Name of v2");
  });

  it("tells the list about a timed read that ends while the form is open", async () => {
    const answers: ((record: Thing) => void)[] = [];
    const { onChanged } = setup({
      moving: () => true,
      interval: 5,
      load: () =>
        new Promise<Thing>((resolve) => {
          answers.push(resolve);
        }),
    });
    await act(async () => {
      answers[0]?.(thing({ version: "v1" }));
      await Promise.resolve();
    });
    // The timed read has started when the form opens.
    await waitFor(() => {
      expect(answers).toHaveLength(2);
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(onChanged).not.toHaveBeenCalled();
    await act(async () => {
      answers[1]?.(thing({ version: "v2" }));
      await Promise.resolve();
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("shows no Edit for a record that cannot be edited", async () => {
    setup({ update: { permission: "Things.Update", shown: () => false, save: vi.fn() } });
    await screen.findByRole("region", { name: "Alpha Running" });
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("hides an action the record does not offer now", async () => {
    setup({
      actions: [{ id: "deploy", label: "Deploy", run: vi.fn(), shown: () => false }],
    });
    await screen.findByRole("region");
    expect(screen.queryByRole("button", { name: "Deploy" })).toBeNull();
  });

  it("reads a moving record again on a timer, calls onChanged when its version changed, and stops when it no longer moves", async () => {
    vi.useFakeTimers();
    const load = vi
      .fn<() => Promise<Thing>>()
      .mockResolvedValueOnce(thing({ state: "deploying" }))
      .mockResolvedValueOnce(thing({ state: "deploying" }))
      .mockResolvedValueOnce(thing({ state: "running", version: "v2" }));
    const { onChanged } = setup({ load, moving: (record) => record.state === "deploying", interval: 1000 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(load).toHaveBeenCalledTimes(2);
    // The same version: the list is left alone.
    expect(onChanged).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(load).toHaveBeenCalledTimes(3);
    expect(onChanged).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("pauses the timed read while the form is open and stops it on unmount", async () => {
    vi.useFakeTimers();
    const load = vi.fn(() => Promise.resolve(thing({ state: "deploying" })));
    const { rendered } = setup({ load, moving: () => true, interval: 1000 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(load).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(load).toHaveBeenCalledTimes(2);
    rendered.unmount();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps the last record on screen when a timed read fails, shows the problem above it, and goes on reading", async () => {
    vi.useFakeTimers();
    const load = vi
      .fn<() => Promise<Thing>>()
      .mockResolvedValueOnce(thing({ state: "deploying" }))
      .mockRejectedValueOnce(
        new ApiError({
          type: "t",
          title: "Unavailable",
          status: 503,
          code: "Eolent.Unavailable",
          traceId: "x",
        }),
      )
      .mockResolvedValueOnce(thing({ state: "running", version: "v2" }));
    setup({ load, moving: (record) => record.state === "deploying", interval: 1000 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(load).toHaveBeenCalledTimes(2);
    // The record, its actions and Edit stay; the problem is shown above the fields.
    const region = screen.getByRole("region", { name: "Alpha Deploying" });
    expect(within(region).getByText("Unavailable")).toBeTruthy();
    expect(within(region).getByRole("button", { name: "Edit" })).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(load).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("region", { name: "Alpha Running" })).toBeTruthy();
    expect(screen.queryByText("Unavailable")).toBeNull();
  });

  it("shows the problem of a failed read with Try again", async () => {
    const load = vi
      .fn<() => Promise<Thing>>()
      .mockRejectedValueOnce(
        new ApiError({ type: "t", title: "Not found", status: 404, code: "Eolent.NotFound", traceId: "x" }),
      )
      .mockResolvedValueOnce(thing());
    setup({ load });
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "Alpha Running" })).toBeTruthy();
  });
});
