import { describe, expect, it, vi } from "vitest";
import {
  AccessFormatError,
  RegistryError,
  createAccess,
  createModuleRegistry,
  createTenantContext,
  loadAccess,
  parseAccessResponse,
} from "./index.ts";

const access = createAccess({
  tenantId: "t1",
  permissions: ["Widgets.Widgets.Read", "Widgets.Widgets"],
  features: { "Widgets.Export": true, "Widgets.Limit": 5, "Widgets.Banner": "hi" },
});

describe("access", () => {
  it("matches permissions exactly", () => {
    expect(access.has("Widgets.Widgets.Read")).toBe(true);
    expect(access.has("Widgets.Widgets.Create")).toBe(false);
    expect(access.has("Widgets")).toBe(false);
    expect(access.hasAny(["Widgets.Widgets.Create", "Widgets.Widgets"])).toBe(true);
  });

  it("allows a requirement only when permission and boolean feature are met", () => {
    expect(access.allows({})).toBe(true);
    expect(access.allows({ permission: "Widgets.Widgets.Read", feature: "Widgets.Export" })).toBe(true);
    expect(access.allows({ permission: "Widgets.Widgets.Read", feature: "Widgets.Limit" })).toBe(false);
    expect(access.allows({ feature: "Widgets.Unknown" })).toBe(false);
    expect(access.feature("Widgets.Limit")).toBe(5);
    expect(access.feature("Widgets.Unknown")).toBeUndefined();
  });

  it("parses the documented response and refuses other shapes", () => {
    expect(
      parseAccessResponse({ tenantId: "t", permissions: ["A.B"], features: { "A.F": false } }).tenantId,
    ).toBe("t");
    for (const body of [
      null,
      "x",
      {},
      { tenantId: "t", permissions: [1], features: {} },
      { tenantId: "t", permissions: [], features: [] },
      { tenantId: "t", permissions: [], features: { "A.F": null } },
    ]) {
      expect(() => parseAccessResponse(body)).toThrow(AccessFormatError);
    }
  });

  it("reads the tenant's name when there is one and ignores it when it is not a usable name", () => {
    const base = { tenantId: "t", permissions: [], features: {} };
    expect(parseAccessResponse({ ...base, tenantName: "Acme" }).tenantName).toBe("Acme");
    expect(createAccess(parseAccessResponse({ ...base, tenantName: "Acme" })).tenantName).toBe("Acme");
    expect(parseAccessResponse({ ...base, tenantName: "  Acme  " }).tenantName).toBe("Acme");
    for (const tenantName of [undefined, "", "   ", 7, null, {}]) {
      const response = parseAccessResponse({ ...base, tenantName });
      expect(response.tenantName).toBeUndefined();
      expect("tenantName" in response).toBe(false);
    }
  });

  it("reads the caller's own user id when the backend gives one and ignores anything else", () => {
    const base = { tenantId: "t", permissions: [], features: {} };
    const id = "0198c4a2-6f1e-7b3a-9c52-3d5e8f1a2b4c";
    expect(parseAccessResponse({ ...base, userId: id }).userId).toBe(id);
    expect(createAccess(parseAccessResponse({ ...base, userId: id })).userId).toBe(id);
    for (const userId of [undefined, "", 7, null, {}]) {
      const response = parseAccessResponse({ ...base, userId });
      expect("userId" in response).toBe(false);
      expect("userId" in createAccess(response)).toBe(false);
    }
  });

  it("reads the tenancy and takes a missing or unknown one as multi", () => {
    const base = { tenantId: "t", permissions: [], features: {} };
    expect(parseAccessResponse({ ...base, tenancy: "single" }).tenancy).toBe("single");
    expect(parseAccessResponse({ ...base, tenancy: "multi" }).tenancy).toBe("multi");
    for (const tenancy of [undefined, "", "Single", "several", 1, null]) {
      expect(parseAccessResponse({ ...base, tenancy }).tenancy).toBe("multi");
    }
    expect(createAccess(base).tenancy).toBe("multi");
    expect(createAccess(base).isSingleTenant).toBe(false);
    expect(createAccess({ ...base, tenancy: "single" }).isSingleTenant).toBe(true);
  });

  it("hides multi-tenant-only requirements in a single-tenant deployment, whatever the caller holds", () => {
    const base = { tenantId: "t", permissions: ["Tenants.Tenants.Read"], features: {} };
    const requirement = { permission: "Tenants.Tenants.Read", multiTenantOnly: true };
    expect(createAccess({ ...base, tenancy: "multi" }).allows(requirement)).toBe(true);
    expect(createAccess(base).allows(requirement)).toBe(true);
    expect(createAccess({ ...base, tenancy: "single" }).allows(requirement)).toBe(false);
    expect(createAccess({ ...base, tenancy: "single" }).allows({ permission: "Tenants.Tenants.Read" })).toBe(
      true,
    );
  });

  it("loads access through a getter", async () => {
    const loaded = await loadAccess(() =>
      Promise.resolve({ tenantId: "t", permissions: ["A.B"], features: {} }),
    );
    expect(loaded.has("A.B")).toBe(true);
  });
});

describe("module registry", () => {
  const widgets = {
    name: "Widgets",
    routes: [
      { id: "widgets.list", path: "/widgets", component: "List", permission: "Widgets.Widgets.Read" },
      { id: "widgets.export", path: "/widgets/export", component: "Export", feature: "Widgets.Export" },
    ],
    menu: [
      { id: "widgets.menu", label: "widgets.menu", route: "widgets.list", order: 20 },
      {
        id: "widgets.export.menu",
        label: "widgets.export",
        route: "widgets.export",
        order: 10,
        feature: "Widgets.Export",
      },
    ],
  };

  it("collects routes and menu and filters them by access", () => {
    const registry = createModuleRegistry<string>();
    registry.register(widgets);
    expect(registry.modules()).toEqual(["Widgets"]);
    expect(registry.routes()).toHaveLength(2);
    expect(registry.menu().map((m) => m.id)).toEqual(["widgets.export.menu", "widgets.menu"]);
    const reader = createAccess({ tenantId: "t", permissions: ["Widgets.Widgets.Read"], features: {} });
    expect(registry.routes(reader).map((r) => r.id)).toEqual(["widgets.list"]);
    expect(registry.menu(reader).map((m) => m.id)).toEqual(["widgets.menu"]);
    expect(registry.menu(access).map((m) => m.id)).toEqual(["widgets.export.menu", "widgets.menu"]);
    expect(registry.routeAt("/widgets")?.component).toBe("List");
    expect(registry.routeAt("/nope")).toBeUndefined();
  });

  it("collects the record searches of the palette, filters them by access and refuses clashes and foreign permissions", () => {
    const find = () => Promise.resolve([]);
    const search = (id: string, permission?: string) => ({
      id,
      label: id,
      useSearch: () => find,
      ...(permission === undefined ? {} : { permission }),
    });
    const registry = createModuleRegistry<string>();
    registry.register({
      name: "Widgets",
      search: [search("widgets.search.a", "Widgets.Widgets.Read"), search("widgets.search.b")],
    });
    const none = createAccess({ tenantId: "t", permissions: [], features: {} });
    expect(registry.searches().map((s) => s.id)).toEqual(["widgets.search.a", "widgets.search.b"]);
    expect(registry.searches(none).map((s) => s.id)).toEqual(["widgets.search.b"]);
    expect(() => {
      registry.register({ name: "Other", search: [search("widgets.search.a")] });
    }).toThrow(/already registered/);
    expect(() => {
      registry.register({ name: "Gadgets", search: [search("gadgets.search", "Widgets.Widgets.Read")] });
    }).toThrow(/belongs to module Widgets/);
    // A refused registration leaves nothing behind.
    expect(registry.searches()).toHaveLength(2);
    expect(registry.modules()).toEqual(["Widgets"]);
  });

  it("collects the create entries, filters them by access and refuses a missing route, a route with parameters and a foreign permission", () => {
    const registry = createModuleRegistry<string>();
    registry.register({
      name: "Widgets",
      routes: [
        { id: "widgets.list", path: "/widgets", component: "L", permission: "Widgets.Widgets.Read" },
        { id: "widgets.one", path: "/widgets/:id", component: "L" },
      ],
      create: [
        { id: "widgets.create", label: "w", route: "widgets.list", permission: "Widgets.Widgets.Create" },
      ],
    });
    expect(registry.creates().map((c) => c.id)).toEqual(["widgets.create"]);
    const reader = createAccess({ tenantId: "t", permissions: ["Widgets.Widgets.Read"], features: {} });
    const creator = createAccess({
      tenantId: "t",
      permissions: ["Widgets.Widgets.Read", "Widgets.Widgets.Create"],
      features: {},
    });
    expect(registry.creates(reader)).toEqual([]);
    expect(registry.creates(creator)).toHaveLength(1);
    expect(() => {
      registry.register({ name: "Other", create: [{ id: "other.create", label: "o", route: "nope" }] });
    }).toThrow(/not registered/);
    expect(() => {
      registry.register({
        name: "Other",
        create: [{ id: "other.create", label: "o", route: "widgets.one" }],
      });
    }).toThrow(/parameters/);
    expect(() => {
      registry.register({
        name: "Other",
        create: [{ id: "widgets.create", label: "o", route: "widgets.list" }],
      });
    }).toThrow(/already registered/);
  });

  it("hides a menu item whose route the caller may not see", () => {
    const registry = createModuleRegistry<string>();
    registry.register({
      name: "Widgets",
      routes: [{ id: "widgets.list", path: "/widgets", component: "L", permission: "Widgets.Widgets.Read" }],
      menu: [{ id: "widgets.menu", label: "m", route: "widgets.list" }],
    });
    expect(registry.menu(createAccess({ tenantId: "t", permissions: [], features: {} }))).toEqual([]);
  });

  it("refuses bad or clashing registrations and leaves the registry unchanged", () => {
    const registry = createModuleRegistry<string>();
    registry.register(widgets);
    const bad: unknown[] = [
      { name: "widgets" },
      { name: "Widgets" },
      { name: "Other", routes: [{ id: "widgets.list", path: "/other", component: "x" }] },
      { name: "Other", routes: [{ id: "other.a", path: "/widgets", component: "x" }] },
      { name: "Other", routes: [{ id: "other.a", path: "/Bad", component: "x" }] },
      { name: "Other", routes: [{ id: "other.a", path: "/other/:Id", component: "x" }] },
      {
        name: "Other",
        routes: [{ id: "other.a", path: "/other", component: "x" }],
        menu: [{ id: "other.menu", label: "m", route: "other.a", group: "Not A Group" }],
      },
      { name: "Other", routes: [{ id: "other.a", path: "/other/:", component: "x" }] },
      { name: "Other", routes: [{ id: "other.a", path: "/other", component: "x", permission: "Other" }] },
      {
        name: "Other",
        routes: [{ id: "other.a", path: "/other", component: "x", permission: "Widgets.Widgets.Read" }],
      },
      {
        name: "Other",
        routes: [{ id: "other.a", path: "/other", component: "x", permission: "other.read" }],
      },
      { name: "Other", menu: [{ id: "other.menu", label: "m", route: "missing" }] },
      {
        name: "Other",
        routes: [{ id: "other.a", path: "/other", component: "x" }],
        menu: [{ id: "widgets.menu", label: "m", route: "other.a" }],
      },
    ];
    for (const module of bad) {
      expect(() => {
        registry.register(module as Parameters<typeof registry.register>[0]);
      }).toThrow(RegistryError);
    }
    expect(registry.modules()).toEqual(["Widgets"]);
    expect(registry.routes()).toHaveLength(2);
    expect(registry.routeAt("/other")).toBeUndefined();
  });
});

describe("tenant context", () => {
  it("tells listeners about changes only", () => {
    const tenant = createTenantContext("a");
    const listener = vi.fn();
    const stop = tenant.subscribe(listener);
    tenant.set("a");
    expect(listener).not.toHaveBeenCalled();
    tenant.set("b");
    expect(tenant.get()).toBe("b");
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    tenant.set(undefined);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(tenant.get()).toBeUndefined();
  });
});

describe("route parameters", () => {
  const registry = () => {
    const r = createModuleRegistry<string>();
    r.register({
      name: "Invoices",
      routes: [
        { id: "invoices.list", path: "/invoices", component: "List" },
        { id: "invoices.one", path: "/invoices/:id", component: "One" },
        { id: "invoices.new", path: "/invoices/new", component: "New" },
        { id: "invoices.line", path: "/invoices/:id/lines/:line", component: "Line" },
      ],
    });
    return r;
  };

  it("takes the value of a parameter, decoded, and keeps the exact path for the list", () => {
    const r = registry();
    expect(r.matchRoute("/invoices")?.route.id).toBe("invoices.list");
    expect(r.matchRoute("/invoices")?.params).toEqual({});
    expect(r.matchRoute("/invoices/42")?.params).toEqual({ id: "42" });
    expect(r.matchRoute("/invoices/a%20b")?.params).toEqual({ id: "a b" });
    expect(r.matchRoute("/invoices/42/lines/7")?.params).toEqual({ id: "42", line: "7" });
    expect(r.routeAt("/invoices/42")?.component).toBe("One");
  });

  it("prefers a static segment to a parameter", () => {
    expect(registry().routeAt("/invoices/new")?.component).toBe("New");
  });

  it("prefers the static segment at the first place two patterns differ, whatever the order of registration", () => {
    for (const order of [
      ["/a/:x/c", "/a/b/:y"],
      ["/a/b/:y", "/a/:x/c"],
    ] as const) {
      const r = createModuleRegistry<string>();
      r.register({
        name: "A",
        routes: order.map((path, index) => ({ id: `a.${String(index)}`, path, component: path })),
      });
      expect(r.routeAt("/a/b/c")?.component).toBe("/a/b/:y");
    }
  });

  it("orders patterns of different lengths consistently", () => {
    for (const order of [
      ["/a/:x/c", "/a/:x", "/a/b/:y"],
      ["/a/b/:y", "/a/:x", "/a/:x/c"],
      ["/a/:x", "/a/:x/c", "/a/b/:y"],
    ] as const) {
      const r = createModuleRegistry<string>();
      r.register({
        name: "A",
        routes: order.map((path, index) => ({ id: `a.${String(index)}`, path, component: path })),
      });
      expect(r.routeAt("/a/b/c")?.component).toBe("/a/b/:y");
      expect(r.routeAt("/a/q")?.component).toBe("/a/:x");
    }
  });

  it("takes a literal colon in the requested path as a value, not as a pattern", () => {
    expect(registry().matchRoute("/invoices/:id")?.params).toEqual({ id: ":id" });
  });

  it("does not match a path of another length, an empty value or a broken escape", () => {
    const r = registry();
    expect(r.matchRoute("/invoices/42/lines")).toBeUndefined();
    expect(r.matchRoute("/invoices/")).toBeUndefined();
    expect(r.matchRoute("/invoices/%E0%A4%A")).toBeUndefined();
    expect(r.matchRoute("/other/1")).toBeUndefined();
  });

  it("refuses two patterns that serve the same requests", () => {
    const r = registry();
    expect(() => {
      r.register({ name: "Other", routes: [{ id: "other.a", path: "/invoices/:number", component: "x" }] });
    }).toThrow(RegistryError);
  });
});
