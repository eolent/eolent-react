import type { ComponentType, ReactNode } from "react";
import type { Client } from "@eolent/api-client";
import type { ModuleRegistration } from "@eolent/core";
import { JobsClientProvider, jobsMessages, jobsModule } from "@eolent/jobs";
import { SettingsClientProvider, settingsMessages, settingsModule } from "@eolent/settings";

/** The platform screens of the kit that the sample shows next to its own pages: the same packages a generated application registers. */
export function platformModules(): readonly ModuleRegistration<ComponentType>[] {
  return [jobsModule(), settingsModule()];
}

/** The texts of those screens, by culture, as the fallback of the translator (the backend does not know their keys). */
export function platformMessages(culture: string): Readonly<Record<string, string>> {
  const pick = (messages: Readonly<Record<string, Readonly<Record<string, string>>>>) =>
    // The language of the culture (`cs-CZ` is `cs`), as the shell's catalog falls back.
    culture.split("-")[0] === "cs" ? { ...messages.en, ...messages.cs } : { ...messages.en };
  return { ...pick(jobsMessages), ...pick(settingsMessages) };
}

/** The client of those screens. */
export function PlatformProviders(props: {
  readonly client: Client;
  readonly children: ReactNode;
}): ReactNode {
  return (
    <JobsClientProvider client={props.client}>
      <SettingsClientProvider client={props.client}>{props.children}</SettingsClientProvider>
    </JobsClientProvider>
  );
}
