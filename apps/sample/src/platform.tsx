import type { ComponentType, ReactNode } from "react";
import type { Client } from "@eolent/api-client";
import { createMessageCatalog } from "@eolent/shell/data";
import type { ModuleRegistration } from "@eolent/core";
import { AuditClientProvider, auditLanguages, auditMessages, auditModule } from "@eolent/audit";
import {
  IdentityClientProvider,
  identityLanguages,
  identityMessages,
  identityModule,
} from "@eolent/identity";
import { JobsClientProvider, jobsLanguages, jobsMessages, jobsModule } from "@eolent/jobs";
import {
  SettingsClientProvider,
  settingsLanguages,
  settingsMessages,
  settingsModule,
} from "@eolent/settings";
import { TenantsClientProvider, tenantsLanguages, tenantsMessages, tenantsModule } from "@eolent/tenants";
import {
  WebhooksClientProvider,
  webhooksLanguages,
  webhooksMessages,
  webhooksModule,
} from "@eolent/webhooks";

/** The platform screens of the kit that the sample shows next to its own pages: the same packages a generated application registers. */
export function platformModules(): readonly ModuleRegistration<ComponentType>[] {
  return [identityModule(), tenantsModule(), auditModule(), jobsModule(), settingsModule(), webhooksModule()];
}

/** The texts of those screens: one catalog, the languages of each module loaded when the culture is chosen (`await platformCatalog.load(culture)`, then `platformCatalog.forCulture(culture)`). */
export const platformCatalog = createMessageCatalog();
platformCatalog.register("identity", { ...identityMessages, ...identityLanguages });
platformCatalog.register("tenants", { ...tenantsMessages, ...tenantsLanguages });
platformCatalog.register("audit", { ...auditMessages, ...auditLanguages });
platformCatalog.register("jobs", { ...jobsMessages, ...jobsLanguages });
platformCatalog.register("settings", { ...settingsMessages, ...settingsLanguages });
platformCatalog.register("webhooks", { ...webhooksMessages, ...webhooksLanguages });

/** The client of those screens. */
export function PlatformProviders(props: {
  readonly client: Client;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <IdentityClientProvider client={props.client}>
      <TenantsClientProvider client={props.client}>
        <AuditClientProvider client={props.client}>
          <JobsClientProvider client={props.client}>
            <SettingsClientProvider client={props.client}>
              <WebhooksClientProvider client={props.client}>{props.children}</WebhooksClientProvider>
            </SettingsClientProvider>
          </JobsClientProvider>
        </AuditClientProvider>
      </TenantsClientProvider>
    </IdentityClientProvider>
  );
}
