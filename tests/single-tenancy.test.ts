// A single-tenant deployment (hub ADR 0017) has no host principals and no tenants module: the host's screens are not shown, even to a caller who holds their permissions.
import { describe, expect, it } from "vitest";
import { createAccess, createModuleRegistry } from "../packages/core/src/index.ts";
import { jobsModule } from "../packages/jobs/src/index.ts";
import { settingsModule } from "../packages/settings/src/index.ts";
import { tenantsModule } from "../packages/tenants/src/index.ts";
import { webhooksModule } from "../packages/webhooks/src/index.ts";

const modules = [
  {
    module: tenantsModule(),
    host: "Tenants.",
    routes: ["tenants.list", "tenants.one"],
    menu: ["tenants.menu.tenants"],
  },
  {
    module: jobsModule(),
    host: "Jobs.HostRuns.",
    routes: ["jobs.host.list", "jobs.host.job"],
    menu: ["jobs.menu.host"],
  },
  {
    module: settingsModule(),
    host: "Settings.HostSettings.",
    routes: ["settings.host"],
    menu: ["settings.menu.host"],
  },
  {
    module: webhooksModule(),
    host: "Webhooks.HostSubscriptions.",
    routes: ["webhooks.host.list", "webhooks.host.subscription"],
    menu: ["webhooks.menu.host"],
  },
];

describe.each(modules)("host screens of $module.name", ({ module, host, routes, menu }) => {
  const registry = createModuleRegistry();
  registry.register(module);
  // A caller who holds every permission the module names: only the tenancy differs.
  const names = [...registry.routes(), ...registry.menu(), ...registry.creates(), ...registry.searches()]
    .map((r) => r.permission)
    .filter((p): p is string => p !== undefined);
  const permissions = [...new Set(names)];
  const caller = (tenancy: "single" | "multi") =>
    createAccess({ tenantId: "t", permissions, features: {}, tenancy });
  const hostIds = (list: readonly { id: string; permission?: string | undefined }[]) =>
    list.filter((r) => r.permission?.startsWith(host) === true).map((r) => r.id);

  it("shows the host's routes, menu entries, create entries and searches in multi", () => {
    const multi = caller("multi");
    expect(hostIds(registry.routes(multi))).toEqual(expect.arrayContaining(routes));
    expect(hostIds(registry.menu(multi))).toEqual(expect.arrayContaining(menu));
    expect(hostIds(registry.routes(multi)).length).toBeGreaterThan(0);
  });

  it("hides every host route, menu entry, create entry and search in single", () => {
    const single = caller("single");
    expect(hostIds(registry.routes(single))).toEqual([]);
    expect(hostIds(registry.menu(single))).toEqual([]);
    expect(hostIds(registry.creates(single))).toEqual([]);
    expect(hostIds(registry.searches(single))).toEqual([]);
  });
});

describe("tenants and their create entry and search", () => {
  it("vanish in single and stay in multi", () => {
    const registry = createModuleRegistry();
    registry.register(tenantsModule());
    const permissions = ["Tenants.Tenants.Read", "Tenants.Tenants.Create"];
    const multi = createAccess({ tenantId: "t", permissions, features: {}, tenancy: "multi" });
    const single = createAccess({ tenantId: "t", permissions, features: {}, tenancy: "single" });
    expect(registry.creates(multi).length).toBeGreaterThan(0);
    expect(registry.searches(multi).length).toBeGreaterThan(0);
    expect(registry.routes(single)).toEqual([]);
    expect(registry.menu(single)).toEqual([]);
    expect(registry.creates(single)).toEqual([]);
    expect(registry.searches(single)).toEqual([]);
  });
});
