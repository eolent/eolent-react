// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiError } from "@eolent/api-client";
import { createAccess } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { CollectionAction } from "./collection-action.tsx";
import type { CollectionActionProps } from "./collection-action.tsx";
import { ToastProvider } from "./toast.tsx";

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

function refusal(): ApiError {
  return new ApiError({
    type: "t",
    title: "The supplier refused the sync",
    status: 409,
    code: "Octo.Sync.Refused",
    traceId: "x",
  });
}

function setup(
  props: Partial<CollectionActionProps> = {},
  permissions: readonly string[] = ["Octo.Products.Sync"],
) {
  const run = vi.fn<(key: string) => Promise<unknown>>(() => Promise.resolve({ created: 3 }));
  const onDone = vi.fn();
  const view = (extra: Partial<CollectionActionProps> = {}): ReactNode => (
    <AccessProvider access={createAccess({ tenantId: "t", permissions: [...permissions], features: {} })}>
      <ToastProvider>
        <CollectionAction
          label="Sync"
          permission="Octo.Products.Sync"
          run={run}
          onDone={onDone}
          {...props}
          {...extra}
        />
      </ToastProvider>
    </AccessProvider>
  );
  const rendered = render(view());
  return { run, onDone, rendered, view };
}

describe("CollectionAction", () => {
  it("calls the action, shows the success toast and loads the list again", async () => {
    const then = vi.fn();
    const { run, onDone } = setup({ then, success: "Synced" });
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(then).toHaveBeenCalledWith({ created: 3 });
    expect(await screen.findByText("Synced")).toBeTruthy();
  });

  it("shows a refusal as a toast and does not load the list again", async () => {
    const { run, onDone } = setup();
    run.mockRejectedValueOnce(refusal());
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    expect(await screen.findByText("The supplier refused the sync")).toBeTruthy();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("keeps the idempotency key for a retry after a failure and renews it after a success", async () => {
    const { run, onDone } = setup();
    run.mockRejectedValueOnce(refusal());
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    await screen.findByText("The supplier refused the sync");
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(2);
    });
    const [first, second, third] = run.mock.calls.map(([key]) => key);
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it("sends one call at a time", async () => {
    let finish: (value: unknown) => void = () => undefined;
    const { run, onDone } = setup();
    run.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const button = screen.getByRole("button", { name: "Sync" });
    fireEvent.click(button);
    await waitFor(() => {
      expect((button as HTMLButtonElement).disabled).toBe(true);
    });
    fireEvent.click(button);
    expect(run).toHaveBeenCalledTimes(1);
    finish({});
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
  });

  it("is not shown without the permission", () => {
    setup({}, []);
    expect(screen.queryByRole("button", { name: "Sync" })).toBeNull();
  });

  it("asks first when it has a question, and sends nothing on cancel", async () => {
    const { run, onDone } = setup({
      ask: { title: "Sync now?", detail: "It reads the whole catalogue.", confirmLabel: "Sync now" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    expect(await screen.findByText("It reads the whole catalogue.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(run).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sync now" }));
    await waitFor(() => {
      expect(onDone).toHaveBeenCalledTimes(1);
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("shows a refusal beside the button when no toast provider is mounted", async () => {
    const run = vi.fn<(key: string) => Promise<unknown>>(() => Promise.reject(refusal()));
    render(
      <AccessProvider access={createAccess({ tenantId: "t", permissions: [], features: {} })}>
        <CollectionAction label="Sync" run={run} onDone={vi.fn()} />
      </AccessProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Sync" }));
    expect(await screen.findByText("The supplier refused the sync")).toBeTruthy();
  });
});
