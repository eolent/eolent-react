import type { ComponentType } from "react";
import { auditLanguages, auditMessages, auditModule } from "@eolent/audit";
import { createModuleRegistry } from "@eolent/core";
//#if (!AuthOwn)
import { identityLanguages, identityMessages, identityModule } from "@eolent/identity";
//#endif
import { jobsLanguages, jobsMessages, jobsModule } from "@eolent/jobs";
import { settingsLanguages, settingsMessages, settingsModule } from "@eolent/settings";
import { createMessageCatalog } from "@eolent/shell/data";
import { tenantsLanguages, tenantsMessages, tenantsModule } from "@eolent/tenants";
import { webhooksLanguages, webhooksMessages, webhooksModule } from "@eolent/webhooks";
import { registerPlatformModule } from "./platform.ts";
//#if (AuthOwn)
import { signInMessages } from "../sign-in-messages.ts";
//#endif
// eolent:imports (`eolent entity add --ui` inserts the import of a module above this line)

/** The routes and the menu of the application's frontend modules (the counterpart of the backend manifests). */
export const registry = createModuleRegistry<ComponentType>();

/** The texts of the modules, by culture; the shell takes the rest from the backend's localization resources. */
export const catalog = createMessageCatalog();

//#if (AuthOwn)
catalog.register("signin", signInMessages);

//#endif
// eolent:register (`eolent entity add --ui` inserts `registry.register(...)` and `catalog.register(...)` above this line)

//#if (AuthOwn)
// The screens of the platform modules that this host has (it has no identity module, so no users and roles): the audit log, the settings, the background jobs and the webhook subscriptions (these two only when the
// host has their modules) and, for a host operator, the tenants. Each appears only for a person who holds its permission.
// They are registered after your own modules, and one is skipped with a warning when a route of yours has the same path or id; delete a line to leave a module out.
//#else
// The screens of the platform modules that every application has: users and roles, the audit log, the settings, the background jobs and the webhook subscriptions (these two only when the host has their modules),
// and, for a host operator, the tenants. Each appears only for a person who holds its permission, so a screen of a module the host does not have never shows. They are registered after your
// own modules, and one is skipped with a warning when a route of yours has the same path or id (a screen of yours at /users wins); delete a line to leave a module out.
//#endif
//#if (!AuthOwn)
registerPlatformModule(registry, catalog, identityModule(), "identity", { ...identityMessages, ...identityLanguages });
//#endif
registerPlatformModule(registry, catalog, auditModule(), "audit", { ...auditMessages, ...auditLanguages });
registerPlatformModule(registry, catalog, tenantsModule(), "tenants", { ...tenantsMessages, ...tenantsLanguages });
registerPlatformModule(registry, catalog, settingsModule(), "settings", { ...settingsMessages, ...settingsLanguages });
registerPlatformModule(registry, catalog, jobsModule(), "jobs", { ...jobsMessages, ...jobsLanguages });
registerPlatformModule(registry, catalog, webhooksModule(), "webhooks", { ...webhooksMessages, ...webhooksLanguages });
