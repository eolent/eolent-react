// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createClient } from "@eolent/api-client";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CollectionAction } from "./collection-action.tsx";
import { RecordSection } from "./record-section.tsx";
import { ToastProvider } from "./toast.tsx";
import { WarningsQuestion } from "./warnings.tsx";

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

afterEach(cleanup);

const refusal = (...items: object[]): Response =>
  new Response(
    JSON.stringify({
      type: "t",
      title: "The request is not valid",
      status: 400,
      code: "Eolent.Validation",
      traceId: "x",
      errors: items,
    }),
    { status: 400, headers: { "content-type": "application/problem+json" } },
  );

const taken = { code: "A.Thing.NameTaken", pointer: "/name", detail: "Another thing has this name." };
const won = { code: "A.Thing.Won", detail: "The thing is won." };

// A backend that warns until the key is sent; without `key`, a person who may not confirm.
function backend(item: object, key: string | undefined, ...more: object[]) {
  const sent: { method: string; confirm: string | null }[] = [];
  const fetchFake: typeof fetch = (_input, init) => {
    const confirm = new Headers(init?.headers).get("eolent-confirm");
    sent.push({ method: init?.method ?? "GET", confirm });
    return Promise.resolve(
      confirm === null
        ? refusal(key === undefined ? item : { ...item, confirm: key }, ...more)
        : init?.method === "PATCH"
          ? new Response(JSON.stringify(record), {
              status: 200,
              headers: { "content-type": "application/json" },
            })
          : new Response(null, { status: 204 }),
    );
  };
  return { sent, client: createClient({ baseUrl: "https://api.example.com", fetch: fetchFake }) };
}

const record = { id: "t1", name: "Alpha", version: "1" };

function show(children: ReactNode) {
  return render(
    <AccessProvider access={createAccess({ tenantId: "t", permissions: ["A.Update"], features: {} })}>
      <ToastProvider>
        {children}
        <WarningsQuestion />
      </ToastProvider>
    </AccessProvider>,
  );
}

function section(client: ReturnType<typeof createClient>, removed: () => void) {
  return (
    <RecordSection<typeof record>
      load={() => Promise.resolve(record)}
      title={(r) => r.name}
      fields={[{ name: "name", label: "Name" }]}
      update={{
        permission: "A.Update",
        save: (_r, changes) =>
          client.patch(
            "/api/v1/widgets/{widgetId}" as never,
            {
              path: { widgetId: "t1" },
              body: changes,
            } as never,
          ),
      }}
      remove={{
        id: "delete",
        label: "Delete",
        run: () =>
          client
            .delete("/api/v1/widgets/{widgetId}" as never, { path: { widgetId: "t1" } } as never)
            .then(() => true),
      }}
      onRemoved={removed}
    />
  );
}

async function press(name: string, within_: HTMLElement = document.body) {
  const button = await within(within_).findByRole("button", { name });
  await act(async () => {
    fireEvent.click(button);
    await Promise.resolve();
  });
}

async function rename() {
  await press("Edit");
  fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Beta" } });
  await press("Save");
}

describe("the question about warnings", () => {
  it("shows the warning of a form and saves when the person goes on", async () => {
    const { client, sent } = backend(taken, "k1");
    show(section(client, () => undefined));
    await rename();
    const dialog = await screen.findByRole("dialog", { name: "Check before you continue" });
    expect(within(dialog).getByText("Another thing has this name.")).toBeTruthy();
    await press("Continue anyway", dialog);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
    });
    expect(sent.map((s) => s.confirm)).toEqual([null, "k1"]);
  });

  it("keeps what was typed and marks the field when the person does not go on", async () => {
    const { client, sent } = backend(taken, "k1");
    show(section(client, () => undefined));
    await rename();
    await press("Cancel", await screen.findByRole("dialog", { name: "Check before you continue" }));
    expect(screen.getByLabelText<HTMLInputElement>(/Name/).value).toBe("Beta");
    expect(screen.getByText("Another thing has this name.")).toBeTruthy();
    expect(sent).toHaveLength(1);
  });

  it("confirms a delete, and says nothing more when the person does not go on", async () => {
    const { client, sent } = backend(won, "k2");
    let removed = 0;
    show(section(client, () => (removed += 1)));
    await press("Delete");
    await press("Cancel", await screen.findByRole("dialog", { name: "Check before you continue" }));
    expect(screen.queryByRole("alert")).toBeNull();
    await press("Delete");
    await press("Continue anyway", await screen.findByRole("dialog", { name: "Check before you continue" }));
    await waitFor(() => {
      expect(removed).toBe(1);
    });
    expect(sent.map((s) => s.confirm)).toEqual([null, null, "k2"]);
  });

  it("confirms an action on a collection", async () => {
    const { client, sent } = backend(won, "k3");
    let finished = 0;
    show(
      <CollectionAction
        label="Close all"
        run={() => client.post("/api/v1/widgets" as never, { body: {} } as never)}
        onDone={() => (finished += 1)}
      />,
    );
    await press("Close all");
    await press("Continue anyway", await screen.findByRole("dialog", { name: "Check before you continue" }));
    await waitFor(() => {
      expect(finished).toBe(1);
    });
    expect(sent.map((s) => s.confirm)).toEqual([null, "k3"]);
  });

  it("shows in the form the message of a field the form does not render", async () => {
    const { client } = backend({ ...won, pointer: "/owner" }, undefined);
    show(section(client, () => undefined));
    await rename();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The thing is won.")).toBeTruthy();
  });

  it("shows in the form the message of no field that comes with a field's message", async () => {
    const { client } = backend(taken, undefined, { code: "A.Thing.Closed", detail: "The thing is closed." });
    show(section(client, () => undefined));
    await rename();
    // The field has its own alert; the form's alert has the message that no field shows.
    const closed = await screen.findByText("The thing is closed.");
    expect(closed.closest('[role="alert"]')).toBeTruthy();
    expect(screen.getAllByText("Another thing has this name.")).toHaveLength(1);
  });

  it("shows the message of a refused field where there is no form", async () => {
    const { client } = backend(taken, undefined);
    show(
      <CollectionAction
        label="Copy"
        run={() => client.post("/api/v1/widgets" as never, { body: {} } as never)}
        onDone={() => undefined}
      />,
    );
    await press("Copy");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Another thing has this name.")).toBeTruthy();
  });

  it("shows a person who may not confirm the message, and no way on", async () => {
    const { client, sent } = backend(won, undefined);
    let removed = 0;
    show(section(client, () => (removed += 1)));
    await press("Delete");
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("The thing is won.", { exact: false })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect([removed, sent.length]).toEqual([0, 1]);
  });
});
