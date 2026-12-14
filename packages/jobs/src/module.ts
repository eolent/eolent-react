import type { ComponentType } from "react";
import type { ModuleRegistration } from "@eolent/core";
import { HostJobsPage, TenantJobsPage } from "./jobs.tsx";

/**
 * The frontend module of Jobs: the tenant's jobs (`/jobs`, one job at `/jobs/:name`, menu group Administration, `Jobs.Runs.Read`) and the host's (`/host-jobs`, `/host-jobs/:name`, menu group Host,
 * `Jobs.HostRuns.Read`, which only host principals hold). Register it with `registry.register(jobsModule())`, give the shell a `JobsClientProvider`, and register `jobsMessages` in the message catalog.
 */
export function jobsModule(): ModuleRegistration<ComponentType> {
  return {
    name: "Jobs",
    routes: [
      { id: "jobs.list", path: "/jobs", component: TenantJobsPage, permission: "Jobs.Runs.Read" },
      { id: "jobs.job", path: "/jobs/:id", component: TenantJobsPage, permission: "Jobs.Runs.Read" },
      {
        id: "jobs.host.list",
        path: "/host-jobs",
        component: HostJobsPage,
        permission: "Jobs.HostRuns.Read",
        multiTenantOnly: true,
      },
      {
        id: "jobs.host.job",
        path: "/host-jobs/:id",
        component: HostJobsPage,
        permission: "Jobs.HostRuns.Read",
        multiTenantOnly: true,
      },
    ],
    menu: [
      {
        id: "jobs.menu.tenant",
        label: "jobs.menu.tenant",
        route: "jobs.list",
        order: 84,
        group: "administration",
        permission: "Jobs.Runs.Read",
      },
      {
        id: "jobs.menu.host",
        label: "jobs.menu.host",
        route: "jobs.host.list",
        order: 94,
        group: "host",
        permission: "Jobs.HostRuns.Read",
        multiTenantOnly: true,
      },
    ],
  };
}
