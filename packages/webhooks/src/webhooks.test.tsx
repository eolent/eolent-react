// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { ApiError } from "@eolent/api-client";
import type { Client } from "@eolent/api-client";
import { createAccess, createModuleRegistry } from "@eolent/core";
import { AccessProvider } from "@eolent/core/react";
import { I18nProvider, ToastProvider, createTranslator, shellMessages } from "@eolent/shell";
import type { ReactNode } from "react";
import {
  HostWebhooksPage,
  MissingClientError,
  TenantWebhooksPage,
  WebhooksClientProvider,
  eventTypesOf,
  webhooksMessages,
  webhooksModule,
} from "./index.ts";

afterEach(cleanup);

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

interface Call {
  readonly method: string;
  readonly path: string;
  readonly options: Record<string, unknown> | undefined;
}

/** A client that answers from a table of `METHOD path` to a function, and records every call. */
function fakeClient(answers: Record<string, (options: Record<string, unknown> | undefined) => unknown>): {
  client: Client;
  calls: Call[];
} {
  const calls: Call[] = [];
  const on =
    (method: string) =>
    (path: string, options?: Record<string, unknown>): Promise<unknown> => {
      calls.push({ method, path, options });
      const answer = answers[`${method} ${path}`];
      if (answer === undefined) {
        return Promise.reject(new Error(`unexpected ${method} ${path}`));
      }
      try {
        return Promise.resolve(answer(options));
      } catch (error) {
        return Promise.reject(error instanceof Error ? error : new Error("failed"));
      }
    };
  return {
    client: {
      get: on("GET"),
      post: on("POST"),
      put: on("PUT"),
      patch: on("PATCH"),
      delete: on("DELETE"),
    } as unknown as Client,
    calls,
  };
}

function Wrapper(props: {
  readonly client: Client;
  readonly permissions: readonly string[];
  readonly culture?: "en" | "cs";
  readonly children: ReactNode;
}): ReactNode {
  const culture = props.culture ?? "en";
  const translator = createTranslator({
    culture,
    messages: webhooksMessages[culture] ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <WebhooksClientProvider client={props.client}>{props.children}</WebhooksClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const secret = "whsec_c2VjcmV0LW9mLXRoZS10ZXN0LW9ubHk=";
const rotated = "whsec_cm90YXRlZC1zZWNyZXQtb2YtdGhlLXRlc3Q=";

const subscription = (version = "v1") => ({
  id: "s1",
  url: "https://receiver.example/hooks",
  eventTypes: ["widgets.*"],
  active: true,
  secretSetAt: "2026-12-08T10:00:00Z",
  createdAt: "2026-12-08T10:00:00Z",
  version,
});

const delivery = (status: string, attempts = 1) => ({
  id: "d1",
  subscriptionId: "s1",
  eventId: "evt-1",
  eventType: "widgets.widget.created",
  status,
  attempts,
  createdAt: "2026-12-08T10:01:00Z",
  lastAttemptAt: "2026-12-08T10:01:01Z",
  lastStatus: status === "failed" ? 500 : 200,
  lastError: status === "failed" ? "The receiver answered 500." : null,
  nextAttemptAt: null,
});

const manage = ["Webhooks.Subscriptions.Manage"];

function tenantBackend(
  extra: Record<string, (options: Record<string, unknown> | undefined) => unknown> = {},
) {
  let created = false;
  return fakeClient({
    "GET /api/v1/webhook-subscriptions": () => ({ items: created ? [subscription()] : [], nextCursor: null }),
    "POST /api/v1/webhook-subscriptions": () => {
      created = true;
      return { ...subscription(), secret };
    },
    "GET /api/v1/webhook-subscriptions/{webhookSubscriptionId}": () => subscription(),
    "GET /api/v1/webhook-deliveries": () => ({ items: [delivery("failed")], nextCursor: null }),
    ...extra,
  });
}

const openDialogs = () => document.querySelectorAll("dialog[open]");

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(webhooksMessages.cs ?? {}).sort()).toEqual(
      Object.keys(webhooksMessages.en ?? {}).sort(),
    );
  });
});

describe("the module", () => {
  it("registers the tenant pages for Webhooks.Subscriptions.Manage and the host pages for Webhooks.HostSubscriptions.Manage, and nothing without them (deny by default)", () => {
    const registry = createModuleRegistry();
    registry.register(webhooksModule());
    const tenant = createAccess({ tenantId: "t", permissions: manage, features: {} });
    expect(registry.routes(tenant).map((route) => route.path)).toEqual([
      "/webhook-subscriptions",
      "/webhook-subscriptions/:id",
    ]);
    expect(registry.menu(tenant).map((item) => [item.label, item.group])).toEqual([
      ["webhooks.menu.tenant", "administration"],
    ]);
    const host = createAccess({
      tenantId: "t",
      permissions: ["Webhooks.HostSubscriptions.Manage"],
      features: {},
    });
    expect(registry.routes(host).map((route) => route.path)).toEqual([
      "/host-webhook-subscriptions",
      "/host-webhook-subscriptions/:id",
    ]);
    for (const permissions of [[], ["Webhooks.Subscriptions"], ["webhooks.subscriptions.manage"]]) {
      const access = createAccess({ tenantId: "t", permissions, features: {} });
      expect(registry.routes(access)).toEqual([]);
      expect(registry.menu(access)).toEqual([]);
    }
  });

  it("says loudly when the client provider is missing", () => {
    const translator = createTranslator({ culture: "en", messages: {}, fallback: shellMessages });
    expect(() =>
      render(
        <I18nProvider translator={translator}>
          <TenantWebhooksPage />
        </I18nProvider>,
      ),
    ).toThrow(MissingClientError);
  });
});

describe("event types typed in a form", () => {
  it("are one per line or comma-separated, trimmed, without empty lines and repeats", () => {
    expect(eventTypesOf(" widgets.* \n\nbilling.invoice.paid, widgets.*\n")).toEqual([
      "widgets.*",
      "billing.invoice.paid",
    ]);
  });
});

describe("the webhooks screen", () => {
  it("creates a subscription with an idempotency key and shows its secret once, in a dialog that Escape does not close", async () => {
    const { client, calls } = tenantBackend();
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    expect(await screen.findByText("There are no subscriptions yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "New subscription" }));
    const form = await screen.findByRole("dialog", { name: "New subscription", hidden: true });
    fireEvent.change(within(form).getByLabelText(/^Address/), {
      target: { value: " https://receiver.example/hooks " },
    });
    fireEvent.change(within(form).getByLabelText(/^Event types/), { target: { value: "widgets.*\n" } });
    fireEvent.click(within(form).getByRole("button", { name: "Create" }));
    const shown = await screen.findByRole("dialog", { name: "The signing secret", hidden: true });
    const post = calls.find((call) => call.method === "POST");
    expect(post?.options).toMatchObject({
      body: { url: "https://receiver.example/hooks", eventTypes: ["widgets.*"] },
    });
    expect((post?.options?.headers as Record<string, string>)["Idempotency-Key"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(within(shown).getByText(secret)).toBeTruthy();
    expect(
      within(shown).getByText("This is the only time the secret is shown. Store it in the receiver now."),
    ).toBeTruthy();
    // No Clipboard API here (jsdom, like an insecure origin): Copy says to select the secret, which stays, and throws nothing.
    fireEvent.click(within(shown).getByRole("button", { name: "Copy" }));
    expect(await within(shown).findByText(/Select the secret above and copy it by hand/)).toBeTruthy();
    expect(within(shown).getByText(secret)).toBeTruthy();
    // Escape (the dialog's cancel event) does not close it.
    fireEvent(shown, new Event("cancel", { cancelable: true }));
    expect(shown.hasAttribute("open")).toBe(true);
    fireEvent.click(within(shown).getByRole("button", { name: "I have stored it" }));
    await waitFor(() => {
      expect(document.body.innerHTML).not.toContain(secret);
    });
    // The new subscription is open, read without its secret.
    expect(await screen.findByRole("region", { name: /receiver\.example/ })).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(secret);
  });

  it("rotates the secret after a question and shows the new one once", async () => {
    const { client, calls } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: null }),
      "POST /api/v1/webhook-subscriptions/{webhookSubscriptionId}/actions/rotate-secret": () => ({
        ...subscription("v2"),
        secret: rotated,
      }),
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    fireEvent.click(await screen.findByRole("button", { name: "Rotate secret" }));
    const question = await screen.findByRole("dialog", { name: "Rotate the signing secret?", hidden: true });
    expect(calls.some((call) => call.path.endsWith("rotate-secret"))).toBe(false);
    fireEvent.click(within(question).getByRole("button", { name: "Rotate secret" }));
    const shown = await screen.findByRole("dialog", { name: "The signing secret", hidden: true });
    expect(within(shown).getByText(rotated)).toBeTruthy();
    fireEvent.click(within(shown).getByRole("button", { name: "I have stored it" }));
    await waitFor(() => {
      expect(document.body.innerHTML).not.toContain(rotated);
    });
  });

  it("changes a subscription with If-Match, and after a 412 keeps what was typed until the person agrees to load the current version", async () => {
    let answer: "stale" | "ok" = "stale";
    let version = "v1";
    const { client, calls } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: null }),
      "GET /api/v1/webhook-subscriptions/{webhookSubscriptionId}": () => subscription(version),
      "PATCH /api/v1/webhook-subscriptions/{webhookSubscriptionId}": () => {
        if (answer === "stale") {
          throw new ApiError({
            type: "urn:eolent:error:Eolent.PreconditionFailed",
            title: "Changed",
            status: 412,
            code: "Eolent.PreconditionFailed",
            traceId: "trace-2",
          });
        }
        return { ...subscription("v2"), active: false };
      },
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    // The subscription opens as a read view; Edit turns it into the form.
    fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
    const active = await screen.findByLabelText("Active: deliver events to this address");
    fireEvent.click(active);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("This record changed meanwhile")).toBeTruthy();
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.options).toMatchObject({ body: { active: false }, headers: { "If-Match": '"v1"' } });
    expect(Object.keys(patch?.options?.body as object)).toEqual(["active"]);
    expect(screen.getByLabelText<HTMLInputElement>("Active: deliver events to this address").checked).toBe(
      false,
    );
    // Someone else's change is the version v2: loading it discards what was typed, after asking.
    version = "v2";
    const reads = (): number =>
      calls.filter((call) => call.path === "/api/v1/webhook-subscriptions/{webhookSubscriptionId}").length;
    const before = reads();
    fireEvent.click(screen.getByRole("button", { name: "Load the current version" }));
    const question = await screen.findByRole("dialog", { name: "Discard your changes?", hidden: true });
    expect(reads()).toBe(before);
    fireEvent.click(within(question).getByRole("button", { name: "Discard and load" }));
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Active: deliver events to this address").checked).toBe(
        true,
      );
    });
    fireEvent.click(screen.getByLabelText("Active: deliver events to this address"));
    answer = "ok";
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(calls.filter((call) => call.method === "PATCH")).toHaveLength(2);
    });
    expect(calls.filter((call) => call.method === "PATCH")[1]?.options).toMatchObject({
      headers: { "If-Match": '"v2"' },
    });
  });

  it("lists the deliveries of the open subscription and resends one, once for a double click", async () => {
    let resends = 0;
    const { client, calls } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: null }),
      "POST /api/v1/webhook-deliveries/{webhookDeliveryId}/actions/resend": async () => {
        resends += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return delivery("succeeded", 2);
      },
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    const table = await screen.findByRole("table", { name: "Deliveries" });
    expect(within(table).getByText("Failed")).toBeTruthy();
    expect(within(table).getByText("500 · The receiver answered 500.")).toBeTruthy();
    expect(calls.find((call) => call.path === "/api/v1/webhook-deliveries")?.options).toMatchObject({
      filter: { subscriptionId: "s1" },
      sort: ["-createdAt"],
    });
    const resend = within(table).getByRole("button", { name: "Resend evt-1" });
    fireEvent.click(resend);
    fireEvent.click(resend);
    expect(await within(table).findByText("Delivered")).toBeTruthy();
    expect(resends).toBe(1);
    fireEvent.change(screen.getByLabelText("Status of the deliveries"), { target: { value: "failed" } });
    await waitFor(() => {
      expect(calls.at(-1)?.options).toMatchObject({ filter: { subscriptionId: "s1", status: "failed" } });
    });
  });

  it("shows the newer status of a delivery after Refresh", async () => {
    let status = "pending";
    const { client } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: null }),
      "GET /api/v1/webhook-deliveries": () => ({ items: [delivery(status)], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    expect(
      await within(await screen.findByRole("table", { name: "Deliveries" })).findByText("Waiting"),
    ).toBeTruthy();
    status = "succeeded";
    fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
    expect(
      await within(await screen.findByRole("table", { name: "Deliveries" })).findByText("Delivered"),
    ).toBeTruthy();
  });

  it("shows a delivery in flight as Sending and one a host answers as delivered as a success", async () => {
    const { client } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: null }),
      "GET /api/v1/webhook-deliveries": () => ({
        items: [delivery("delivered"), { ...delivery("delivering"), id: "d2", eventId: "evt-2" }],
        nextCursor: null,
      }),
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    const table = await screen.findByRole("table", { name: "Deliveries" });
    expect(within(table).getByText("Delivered")).toBeTruthy();
    expect(within(table).getByText("Sending")).toBeTruthy();
  });

  it("lists the subscriptions as one page, with a notice instead of a load more when the backend says there are more", async () => {
    const { client, calls } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: "next" }),
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    expect(await screen.findByText("The backend has more subscriptions than it listed here.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
    expect(calls.filter((call) => call.path === "/api/v1/webhook-subscriptions")).toHaveLength(1);
  });

  it("deletes a subscription only after a question", async () => {
    const { client, calls } = tenantBackend({
      "GET /api/v1/webhook-subscriptions": () => ({ items: [subscription()], nextCursor: null }),
      "DELETE /api/v1/webhook-subscriptions/{webhookSubscriptionId}": () => undefined,
    });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    const question = await screen.findByRole("dialog", {
      name: "Delete the subscription of https://receiver.example/hooks?",
      hidden: true,
    });
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    fireEvent.click(within(question).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("The subscription was deleted")).toBeTruthy();
    expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    await waitFor(() => {
      expect(openDialogs()).toHaveLength(0);
    });
  });

  it("uses the host operations on the host page, with no edit form (the host subscriptions have no change)", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/host-webhook-subscriptions": () => ({ items: [subscription()] }),
      "GET /api/v1/host-webhook-deliveries": () => ({ items: [], nextCursor: null }),
    });
    render(
      <Wrapper client={client} permissions={["Webhooks.HostSubscriptions.Manage"]}>
        <HostWebhooksPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Host webhooks", level: 1 })).toBeTruthy();
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    expect(await screen.findByText("No event has been delivered to this address yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.getByRole("button", { name: "Rotate secret" })).toBeTruthy();
    expect(calls.every((call) => call.path.startsWith("/api/v1/host-webhook"))).toBe(true);
  });

  it("shows the host subscription the list reloaded, not the row it opened with", async () => {
    let rotated = false;
    const { client, calls } = fakeClient({
      "GET /api/v1/host-webhook-subscriptions": () => ({
        items: [rotated ? { ...subscription("v2"), eventTypes: ["gadgets.*"] } : subscription()],
      }),
      "GET /api/v1/host-webhook-deliveries": () => ({ items: [], nextCursor: null }),
      "POST /api/v1/host-webhook-subscriptions/{hostWebhookSubscriptionId}/actions/rotate-secret": () => {
        rotated = true;
        return { ...subscription("v2"), eventTypes: ["gadgets.*"], secret: "whsec_test" };
      },
    });
    render(
      <Wrapper client={client} permissions={["Webhooks.HostSubscriptions.Manage"]}>
        <HostWebhooksPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("link", { name: "https://receiver.example/hooks" }));
    expect(await screen.findByText("widgets.*")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Rotate secret" }));
    const ask = await screen.findByRole("dialog", { name: "Rotate the signing secret?", hidden: true });
    fireEvent.click(within(ask).getByRole("button", { name: "Rotate secret", hidden: true }));
    await waitFor(() => {
      expect(calls.some((call) => call.path.endsWith("/rotate-secret"))).toBe(true);
    });
    await waitFor(() => {
      expect(
        calls.filter((call) => call.path === "/api/v1/host-webhook-subscriptions").length,
      ).toBeGreaterThan(1);
    });
    // The section is replaced when the list answers, so it is looked up again each time.
    await waitFor(() => {
      const region = within(screen.getByRole("region", { name: /receiver\.example/ }));
      expect(region.getByText("gadgets.*")).toBeTruthy();
      expect(region.queryByText("widgets.*")).toBeNull();
    });
  });

  it("renders in Czech", async () => {
    const { client } = tenantBackend();
    render(
      <Wrapper client={client} permissions={manage} culture="cs">
        <TenantWebhooksPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Webhooky", level: 1 })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nový odběr" })).toBeTruthy();
  });
});
