import type { ComponentType, ReactNode } from "react";
import type { Client } from "@eolent/api-client";
import type { ModuleRegistration } from "@eolent/core";
import { AuditClientProvider, auditMessages, auditModule } from "@eolent/audit";
import { IdentityClientProvider, identityMessages, identityModule } from "@eolent/identity";
import { JobsClientProvider, jobsMessages, jobsModule } from "@eolent/jobs";
import { SettingsClientProvider, settingsMessages, settingsModule } from "@eolent/settings";
import { TenantsClientProvider, tenantsMessages, tenantsModule } from "@eolent/tenants";
import { WebhooksClientProvider, webhooksMessages, webhooksModule } from "@eolent/webhooks";

/** The platform screens of the kit that the sample shows next to its own pages: the same packages a generated application registers. */
export function platformModules(): readonly ModuleRegistration<ComponentType>[] {
  return [identityModule(), tenantsModule(), auditModule(), jobsModule(), settingsModule(), webhooksModule()];
}

/** The texts of those screens, by culture, as the fallback of the translator (the backend does not know their keys). */
export function platformMessages(culture: string): Readonly<Record<string, string>> {
  const pick = (messages: Readonly<Record<string, Readonly<Record<string, string>>>>) =>
    // The language of the culture (`cs-CZ` is `cs`), as the shell's catalog falls back.
    culture.split("-")[0] === "cs" ? { ...messages.en, ...messages.cs } : { ...messages.en };
  return {
    ...pick(identityMessages),
    ...pick(tenantsMessages),
    ...pick(auditMessages),
    ...pick(jobsMessages),
    ...pick(settingsMessages),
    ...pick(webhooksMessages),
  };
}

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
