import type { Access, Requirement } from "./access.ts";
import { isValidName } from "./access.ts";
import { moduleNamePattern, moduleOf } from "./names.ts";

/** A route a module contributes. `component` is whatever the shell renders (a React component, a lazy loader); the registry never calls it. */
export interface RouteDefinition<TComponent = unknown> extends Requirement {
  /** Unique across all modules, for example `widgets.list`. */
  readonly id: string;
  /** The path inside the shell, starting with `/` and without a trailing slash (except the root). */
  readonly path: string;
  readonly component: TComponent;
}

/** A menu entry a module contributes. `label` is a localization key, never display text. */
export interface MenuItemDefinition extends Requirement {
  readonly id: string;
  readonly label: string;
  /** The `id` of one of the registry's routes. */
  readonly route: string;
  /** Lower comes first; items with the same order are sorted by `label`. */
  readonly order?: number;
}

/** What a frontend module registers: the counterpart of a backend module's manifest. */
export interface ModuleRegistration<TComponent = unknown> {
  /** The PascalCase module name, the same as in its manifest, for example `Widgets`. */
  readonly name: string;
  readonly routes?: readonly RouteDefinition<TComponent>[];
  readonly menu?: readonly MenuItemDefinition[];
}

/** Thrown when a registration is invalid or clashes with another, at registration time rather than at render time. */
export class RegistryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistryError";
  }
}

export interface ModuleRegistry<TComponent = unknown> {
  register(module: ModuleRegistration<TComponent>): void;
  /** The names of the registered modules, in registration order. */
  modules(): readonly string[];
  /** Every route, or only those the caller may see. */
  routes(access?: Access): readonly RouteDefinition<TComponent>[];
  /** The menu in display order; with an access, only the items the caller may see (and whose route the caller may see). */
  menu(access?: Access): readonly MenuItemDefinition[];
  /** The route that serves a path, if any (exact match). */
  routeAt(path: string): RouteDefinition<TComponent> | undefined;
}

// Static paths only: routeAt matches exactly, so a parameterized path would register and never be served. Parameters arrive with the shell's router (R5).
const pathPattern = /^\/([a-z0-9-]+(\/[a-z0-9-]+)*)?$/;

/** Creates an empty registry. A shell holds one; each frontend module registers into it once at start-up. */
export function createModuleRegistry<TComponent = unknown>(): ModuleRegistry<TComponent> {
  const modules: string[] = [];
  const routes = new Map<string, RouteDefinition<TComponent>>();
  const paths = new Map<string, string>();
  const menu = new Map<string, MenuItemDefinition>();

  function checkRequirement(owner: string, what: string, requirement: Requirement): void {
    for (const name of [requirement.permission, requirement.feature]) {
      if (name === undefined) {
        continue;
      }
      if (!isValidName(name)) {
        throw new RegistryError(`${what} names "${name}", which is not a permission or feature name.`);
      }
      if (moduleOf(name) !== owner) {
        throw new RegistryError(
          `${what} names "${name}", which belongs to module ${moduleOf(name)}, not ${owner}.`,
        );
      }
    }
  }

  return {
    register(module) {
      if (!moduleNamePattern.test(module.name)) {
        throw new RegistryError(`"${module.name}" is not a module name (PascalCase).`);
      }
      if (modules.includes(module.name)) {
        throw new RegistryError(`Module ${module.name} is already registered.`);
      }
      // Everything is checked before anything is stored, so a failed registration leaves the registry as it was.
      const newRoutes = new Map<string, RouteDefinition<TComponent>>();
      const newPaths = new Map<string, string>();
      for (const route of module.routes ?? []) {
        const what = `Route ${route.id} of ${module.name}`;
        if (routes.has(route.id) || newRoutes.has(route.id)) {
          throw new RegistryError(`${what} is already registered.`);
        }
        if (!pathPattern.test(route.path)) {
          throw new RegistryError(
            `${what} has the path "${route.path}", which is not a lowercase path starting with /.`,
          );
        }
        const clash = paths.get(route.path) ?? newPaths.get(route.path);
        if (clash !== undefined) {
          throw new RegistryError(
            `${what} has the path "${route.path}", which route ${clash} already serves.`,
          );
        }
        checkRequirement(module.name, what, route);
        newRoutes.set(route.id, route);
        newPaths.set(route.path, route.id);
      }
      const newMenu = new Map<string, MenuItemDefinition>();
      for (const item of module.menu ?? []) {
        const what = `Menu item ${item.id} of ${module.name}`;
        if (menu.has(item.id) || newMenu.has(item.id)) {
          throw new RegistryError(`${what} is already registered.`);
        }
        if (!routes.has(item.route) && !newRoutes.has(item.route)) {
          throw new RegistryError(`${what} points to route ${item.route}, which is not registered.`);
        }
        checkRequirement(module.name, what, item);
        newMenu.set(item.id, item);
      }
      modules.push(module.name);
      newRoutes.forEach((route, id) => routes.set(id, route));
      newPaths.forEach((id, path) => paths.set(path, id));
      newMenu.forEach((item, id) => menu.set(id, item));
    },
    modules: () => [...modules],
    routes: (access) => [...routes.values()].filter((route) => access === undefined || access.allows(route)),
    menu: (access) =>
      [...menu.values()]
        .filter(
          (item) =>
            access === undefined || (access.allows(item) && access.allows(routes.get(item.route) ?? {})),
        )
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label, "en")),
    routeAt: (path) => {
      const id = paths.get(path);
      return id === undefined ? undefined : routes.get(id);
    },
  };
}
