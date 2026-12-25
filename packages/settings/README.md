# @eolent/settings

The screens of the Settings module: the settings of a tenant and of the deployment, grouped by module, changed in place, with the rules of secret settings: a secret is never shown back. It is a frontend module for the Eolent shell: it brings its routes, menu entries and permissions (the names of the backend manifest), and its texts in English and Czech.

Part of [Eolent](https://github.com/eolent/eolent), the open-source modular framework for multi-tenant business applications. This package is released together with the other `@eolent/*` packages, with one version.

```bash
npm install @eolent/settings
```

```tsx
import { SettingsClientProvider, settingsMessages, settingsModule } from "@eolent/settings";

registry.register(settingsModule());
catalog.register("settings", settingsMessages);
// <SettingsClientProvider client={client}> around the shell: the client of `createClient` from @eolent/api-client
```

- A setting that is not secret shows the value that applies and whether it is set at this level ("not set here" when it comes from the next level). _Change_ opens a dialog with a field of the setting's type; _Clear_ asks first and removes the value at this level.
- **A secret is never shown back** (spec/settings.md section 2): its row shows _Set_ with the time of the last change, or _Not set_. _Replace_ opens a password field (`autocomplete="new-password"`) that starts empty every time; what was typed lives only in the open dialog and is never put in the address, a toast or a message. An empty secret is not sent: removing it is _Clear_.
- A setting of scope `user` shows the tenant's value, which applies to every user without a value of their own; changing it changes that value, never a user's own.
- A value the backend refuses is shown under the field.
- Changing a value needs `Settings.Settings.Manage` (host: `Settings.HostSettings.Manage`).

## API

### `@eolent/settings`

- `SettingsClientProvider` (function): Gives the screens of the module the client of the backend (`createClient` of `@eolent/api-client`: the operations of the platform modules are the same in every host).
- `MissingClientError` (class): Thrown when a screen of the module is used without its client: a wiring mistake, never "no data".
- `useClient` (function): The client of the nearest provider.
- `SettingsPage` (function): The settings of a scope (`scope`: `tenant` or `host`), grouped by module, changed in a dialog and cleared after a question; a secret is shown only as set or not set.
- `TenantSettingsPage` (function): `SettingsPage` for the tenant's values (`/settings`).
- `HostSettingsPage` (function): `SettingsPage` for the deployment's values (`/host-settings`), for host operators.
- `settingsLanguages` (value): The other languages of the Settings screens, one lazy file each (`messages.de.ts`, ...; German, Spanish, French, Italian, Brazilian Portuguese, Polish, Dutch, Slovak, Japanese, Simplified Chinese): register with `catalog.register("settings", { ...settingsMessages, ...settingsLanguages })`; a language is fetched when it is chosen and shows English if it cannot be.
- `settingsMessages` (value): The texts of the Settings screens, by culture; every key starts with `settings.` (register them with `createMessageCatalog().register("settings", settingsMessages)`).
- `settingsModule` (function): The frontend module of Settings: `/settings` (menu group Administration, `Settings.Settings.Read`) and `/host-settings` (menu group Host, `Settings.HostSettings.Read`). A setting has no page of its own (it is changed in a dialog). Register it with `registry.register(settingsModule())`, give the shell a `SettingsClientProvider`, and register `settingsMessages` in the message catalog.
- `settingsApi` (function): The operations of a scope over a client (`settingsApi(client, "host")`): the list, set a value, clear a value.
- `settingsScopeInfo` (value): The address of the page and the read and manage permissions of each scope.
- `moduleOf` (function): The module a setting belongs to: the prefix of its name.
- `valueOf` (function): The value to send for what a person typed, by the setting's type: a number for `integer` and `number`, a boolean for `boolean`, the text otherwise; text that is not of the type is sent as it is, for the backend to refuse.
- `valueTypes` (value): The value types of a setting: `boolean`, `integer`, `number`, `string`, `secret`.
- `Setting` (type): A setting as the API shows it: `name`, `valueType`, `scope`, `isSet`, `updatedAt`, and `value` for a setting that is not secret.
- `SettingScope` (type): `"tenant" | "host"`: which values a page shows.
- `SettingsApi` (interface): What `settingsApi` returns.

Source and documentation: https://github.com/eolent/eolent-react. Licence: Apache-2.0.
