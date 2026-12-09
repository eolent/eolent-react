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
  HostSettingsPage,
  MissingClientError,
  SettingsClientProvider,
  TenantSettingsPage,
  settingsMessages,
  settingsModule,
  valueOf,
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
    messages: settingsMessages[culture] ?? {},
    fallback: shellMessages,
  });
  return (
    <I18nProvider translator={translator}>
      <ToastProvider>
        <AccessProvider
          access={createAccess({ tenantId: "t", permissions: props.permissions, features: {} })}
        >
          <SettingsClientProvider client={props.client}>{props.children}</SettingsClientProvider>
        </AccessProvider>
      </ToastProvider>
    </I18nProvider>
  );
}

const marker = "sk_live_do-not-show-9f3c";

interface Stored {
  culture: string;
  apiKey: boolean;
  apiKeyAt: string | undefined;
}

/** A backend of three settings: a text, a boolean and a secret. A secret's read has no value, as spec/settings.md section 2 says; the fake keeps what was sent only to check it. */
function backend(initial?: Partial<Stored>): { client: Client; calls: Call[]; sent: unknown[] } {
  const state: Stored = { culture: "en", apiKey: false, apiKeyAt: undefined, ...initial };
  const sent: unknown[] = [];
  const list = () => ({
    items: [
      {
        name: "Localization.DefaultCulture",
        valueType: "string",
        scope: "tenant",
        value: state.culture,
        isSet: state.culture !== "en",
      },
      { name: "Widgets.Notify", valueType: "boolean", scope: "user", value: true, isSet: false },
      {
        name: "Widgets.Register.ApiKey",
        valueType: "secret",
        scope: "tenant",
        isSet: state.apiKey,
        ...(state.apiKeyAt === undefined ? {} : { updatedAt: state.apiKeyAt }),
      },
    ],
    nextCursor: null,
  });
  const fake = fakeClient({
    "GET /api/v1/settings": list,
    "PUT /api/v1/settings/{settingName}": (options) => {
      const name = (options?.path as { settingName: string }).settingName;
      const value = (options?.body as { value: unknown }).value;
      sent.push(value);
      if (name === "Widgets.Register.ApiKey") {
        state.apiKey = true;
        state.apiKeyAt = "2026-12-08T10:00:00Z";
        return { name, valueType: "secret", scope: "tenant", isSet: true, updatedAt: state.apiKeyAt };
      }
      if (value === "xx") {
        throw new ApiError({
          type: "urn:eolent:error:Eolent.Validation",
          title: "The request is not valid",
          status: 400,
          code: "Eolent.Validation",
          traceId: "trace-1",
          errors: [
            { pointer: "/value", code: "Settings.Culture", detail: "Not a culture this application knows." },
          ] as unknown as Record<string, never>[],
        });
      }
      state.culture = String(value);
      return list().items[0];
    },
    "DELETE /api/v1/settings/{settingName}": (options) => {
      const name = (options?.path as { settingName: string }).settingName;
      if (name === "Widgets.Register.ApiKey") {
        state.apiKey = false;
        state.apiKeyAt = undefined;
      } else {
        state.culture = "en";
      }
      return undefined;
    },
  });
  return { ...fake, sent };
}

/** Nothing the page shows, labels or links to holds the marker: the text, every attribute, the value of every field and the address. */
function assertNowhere(text: string): void {
  expect(document.body.textContent).not.toContain(text);
  expect(document.body.innerHTML).not.toContain(text);
  for (const input of Array.from(document.querySelectorAll("input"))) {
    expect(input.value).not.toContain(text);
  }
  expect(window.location.href).not.toContain(text);
}

const read = ["Settings.Settings.Read"];
const manage = ["Settings.Settings.Read", "Settings.Settings.Manage"];

describe("the texts", () => {
  it("has every English text in Czech too", () => {
    expect(Object.keys(settingsMessages.cs ?? {}).sort()).toEqual(
      Object.keys(settingsMessages.en ?? {}).sort(),
    );
  });
});

describe("the module", () => {
  it("registers the tenant page for Settings.Settings.Read and the host page for Settings.HostSettings.Read, and nothing without them (deny by default)", () => {
    const registry = createModuleRegistry();
    registry.register(settingsModule());
    const tenant = createAccess({ tenantId: "t", permissions: read, features: {} });
    expect(registry.routes(tenant).map((route) => route.path)).toEqual(["/settings"]);
    expect(registry.menu(tenant).map((item) => [item.label, item.group])).toEqual([
      ["settings.menu.tenant", "administration"],
    ]);
    const host = createAccess({ tenantId: "t", permissions: ["Settings.HostSettings.Read"], features: {} });
    expect(registry.routes(host).map((route) => route.path)).toEqual(["/host-settings"]);
    for (const permissions of [
      [],
      ["Settings.Settings"],
      ["Settings.Settings.Manage"],
      ["settings.settings.read"],
    ]) {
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
          <TenantSettingsPage />
        </I18nProvider>,
      ),
    ).toThrow(MissingClientError);
  });
});

describe("the value of a field", () => {
  it("is sent as the setting's type, and text that is not of the type is left for the backend to refuse", () => {
    expect(valueOf("integer", " 42 ")).toBe(42);
    expect(valueOf("integer", "4.5")).toBe("4.5");
    expect(valueOf("integer", "0x10")).toBe("0x10");
    expect(valueOf("integer", "0b1")).toBe("0b1");
    expect(valueOf("number", "1e3")).toBe("1e3");
    expect(valueOf("number", "-2.25")).toBe(-2.25);
    expect(valueOf("integer", "9007199254740993")).toBe("9007199254740993");
    expect(valueOf("number", "4.5")).toBe(4.5);
    expect(valueOf("number", "")).toBe("");
    expect(valueOf("boolean", "true")).toBe(true);
    expect(valueOf("boolean", "false")).toBe(false);
    expect(valueOf("string", " a ")).toBe(" a ");
    expect(valueOf("secret", " s ")).toBe(" s ");
  });
});

describe("the settings screen", () => {
  it("groups the settings by module and shows a secret only as set or not set, and offers no change without the permission", async () => {
    const { client } = backend({ apiKey: true, apiKeyAt: "2026-12-01T09:00:00Z" });
    render(
      <Wrapper client={client} permissions={read}>
        <TenantSettingsPage />
      </Wrapper>,
    );
    const widgets = await screen.findByRole("table", { name: "Widgets" });
    expect(screen.getByRole("table", { name: "Localization" })).toBeTruthy();
    const secretRow = within(widgets).getByText("Widgets.Register.ApiKey").closest("tr") as HTMLElement;
    expect(within(secretRow).getByText("Set")).toBeTruthy();
    expect(within(secretRow).getByText(/^changed /)).toBeTruthy();
    const notify = within(widgets).getByText("Widgets.Notify").closest("tr") as HTMLElement;
    expect(within(notify).getByText("Yes")).toBeTruthy();
    expect(within(notify).getByText("not set here")).toBeTruthy();
    // A user-scoped setting on the tenant page: its value is the tenant's, for the users who have none of their own.
    expect(within(notify).getByText("for every user without a value of their own")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Change|Replace|Clear)/ })).toBeNull();
  });

  it("replaces a secret from an empty password field, never shows it back, and starts empty again the next time", async () => {
    const { client, sent } = backend();
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantSettingsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Set Widgets.Register.ApiKey" }));
    let dialog = await screen.findByRole("dialog", { name: "Change Widgets.Register.ApiKey", hidden: true });
    let field = within(dialog).getByLabelText<HTMLInputElement>("New value");
    expect(field.type).toBe("password");
    expect(field.autocomplete).toBe("new-password");
    expect(field.value).toBe("");
    // An empty secret is not sent.
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await within(dialog).findByText("Type the new value. To remove the secret, use Clear."),
    ).toBeTruthy();
    expect(sent).toEqual([]);
    // Spaces only are empty too.
    fireEvent.change(field, { target: { value: "   " } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(sent).toEqual([]);
    fireEvent.change(field, { target: { value: marker } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await screen.findByText("The setting was saved")).toBeTruthy();
    expect(sent).toEqual([marker]);
    await waitFor(() => {
      expect(document.querySelectorAll("dialog[open]")).toHaveLength(0);
    });
    const row = (await screen.findByText("Widgets.Register.ApiKey")).closest("tr") as HTMLElement;
    await waitFor(() => {
      expect(within(row).getByText("Set")).toBeTruthy();
    });
    assertNowhere(marker);
    fireEvent.click(screen.getByRole("button", { name: "Replace Widgets.Register.ApiKey" }));
    dialog = await screen.findByRole("dialog", { name: "Change Widgets.Register.ApiKey", hidden: true });
    field = within(dialog).getByLabelText<HTMLInputElement>("New value");
    expect(field.value).toBe("");
    assertNowhere(marker);
  });

  it("changes a plain value, shows the backend's refusal under the field, and clears a value after a question", async () => {
    const { client, calls } = backend({ culture: "cs" });
    render(
      <Wrapper client={client} permissions={manage}>
        <TenantSettingsPage />
      </Wrapper>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Change Localization.DefaultCulture" }));
    const dialog = await screen.findByRole("dialog", {
      name: "Change Localization.DefaultCulture",
      hidden: true,
    });
    const field = within(dialog).getByLabelText<HTMLInputElement>("Value");
    expect(field.value).toBe("cs");
    fireEvent.change(field, { target: { value: "xx" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Not a culture this application knows.")).toBeTruthy();
    fireEvent.change(field, { target: { value: "de" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(document.querySelectorAll("dialog[open]")).toHaveLength(0);
    });
    expect(await screen.findByText("de")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear Localization.DefaultCulture" }));
    const question = await screen.findByRole("dialog", {
      name: "Clear Localization.DefaultCulture?",
      hidden: true,
    });
    expect(calls.some((call) => call.method === "DELETE")).toBe(false);
    fireEvent.click(within(question).getByRole("button", { name: "Clear" }));
    await waitFor(() => {
      expect(calls.some((call) => call.method === "DELETE")).toBe(true);
    });
    expect(await screen.findByText("The setting was cleared")).toBeTruthy();
    // The list is read again: the value of the next level applies.
    expect(await screen.findByText("en")).toBeTruthy();
  });

  it("uses the host operations on the host page", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/host-settings": () => ({
        items: [{ name: "Widgets.Register.ApiKey", valueType: "secret", scope: "tenant", isSet: false }],
        nextCursor: null,
      }),
    });
    render(
      <Wrapper client={client} permissions={["Settings.HostSettings.Read", "Settings.HostSettings.Manage"]}>
        <HostSettingsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Host settings", level: 1 })).toBeTruthy();
    expect(screen.getByText("Not set")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Set Widgets.Register.ApiKey" }).textContent).toBe("Set");
    expect(calls.map((call) => call.path)).toEqual(["/api/v1/host-settings"]);
  });

  it("renders in Czech", async () => {
    const { client } = backend();
    render(
      <Wrapper client={client} permissions={read} culture="cs">
        <TenantSettingsPage />
      </Wrapper>,
    );
    expect(await screen.findByRole("heading", { name: "Nastavení", level: 1 })).toBeTruthy();
    expect(await screen.findByText("Nenastaveno")).toBeTruthy();
  });
});
