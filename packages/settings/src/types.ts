import type { Client, paths } from "@eolent/api-client";

type JsonBody<Op> = Op extends { responses: { 200: { content: { "application/json": infer B } } } }
  ? B
  : never;

/**
 * A setting as the API shows it (`GET /api/v1/settings`, `GET /api/v1/host-settings`): its name, value type and scope, whether a value is set at this level and, for a setting that is not secret, the value that
 * applies here. A secret setting never has a value (spec/settings.md section 2): only `isSet` and `updatedAt`.
 */
export type Setting = JsonBody<paths["/api/v1/settings/{settingName}"]["get"]>;

/** Which values a page shows and changes: the tenant's or the deployment's (global, for host operators). */
export type SettingScope = "tenant" | "host";

/** The value types of a setting (spec/module.schema.json, `$defs/setting`). */
export const valueTypes = ["boolean", "integer", "number", "string", "secret"] as const;

/** What a scope reads and changes: the address of its page, its permissions and its operations. The tenant and the host operations have the same shapes and differ in their paths and permissions. */
export interface SettingsApi {
  readonly path: string;
  readonly read: string;
  readonly manage: string;
  /**
   * The declared settings with their values. The operation takes no cursor (it lists what the installed modules declare, a bounded set), so `nextCursor` is null; a backend that answers another
   * value is shown with a notice rather than silently cut.
   */
  readonly list: (
    signal: AbortSignal,
  ) => Promise<{ readonly items: readonly Setting[]; readonly nextCursor?: string | null }>;
  readonly set: (name: string, value: unknown) => Promise<Setting>;
  /** Resolves with `true`: the backend answers `204` with no body, and `useChange` reads `undefined` as a failure. */
  readonly clear: (name: string) => Promise<true>;
}

/** The address and permissions of each scope, in one place: the pages take the scope and never name a path themselves. */
export const settingsScopeInfo: Readonly<
  Record<SettingScope, { path: string; read: string; manage: string }>
> = {
  tenant: { path: "/settings", read: "Settings.Settings.Read", manage: "Settings.Settings.Manage" },
  host: {
    path: "/host-settings",
    read: "Settings.HostSettings.Read",
    manage: "Settings.HostSettings.Manage",
  },
};

/** A call that answers `204` with no body, as `true`: `useChange` reads `undefined` as a failure. Both scopes' clears use it, so they cannot drift apart. */
function done(call: Promise<unknown>): Promise<true> {
  return call.then(() => true as const);
}

/** The operations of a scope over a client. */
export function settingsApi(client: Client, scope: SettingScope): SettingsApi {
  if (scope === "host") {
    return {
      ...settingsScopeInfo.host,
      list: (signal) => client.get("/api/v1/host-settings", { signal }),
      set: (name, value) =>
        client.put("/api/v1/host-settings/{settingName}", { path: { settingName: name }, body: { value } }),
      clear: (name) =>
        done(client.delete("/api/v1/host-settings/{settingName}", { path: { settingName: name } })),
    };
  }
  return {
    ...settingsScopeInfo.tenant,
    list: (signal) => client.get("/api/v1/settings", { signal }),
    set: (name, value) =>
      client.put("/api/v1/settings/{settingName}", { path: { settingName: name }, body: { value } }),
    clear: (name) => done(client.delete("/api/v1/settings/{settingName}", { path: { settingName: name } })),
  };
}

/** The module a setting belongs to: the prefix of its name (`Widgets.Register.ApiKey` belongs to `Widgets`). */
export function moduleOf(name: string): string {
  const dot = name.indexOf(".");
  return dot <= 0 ? name : name.slice(0, dot);
}

/**
 * The value to send for what a person typed, by the setting's type: a number for `integer` and `number`, a boolean for `boolean`, the text for `string` and `secret`. Text that is not a number of the type is sent as
 * it is, so the backend refuses it with its own message under the field (the browser does not validate).
 */
export function valueOf(valueType: string, typed: string): unknown {
  const text = typed.trim();
  if (valueType === "boolean") {
    return text === "true" ? true : text === "false" ? false : typed;
  }
  if (valueType === "integer" || valueType === "number") {
    // Plain decimal notation only: Number() would also take hex (0x10), binary (0b1), exponents (1e3) and an empty string.
    const plain = valueType === "integer" ? /^-?\d+$/ : /^-?\d+(\.\d+)?$/;
    if (!plain.test(text)) {
      return typed;
    }
    const parsed = Number(text);
    // A whole number beyond the range a JavaScript number holds exactly is sent as typed, so the backend gets the exact digits (and refuses them if it cannot store them), never a rounded number.
    if (valueType === "integer" && !Number.isSafeInteger(parsed)) {
      return typed;
    }
    return Number.isFinite(parsed) ? parsed : typed;
  }
  return typed;
}
