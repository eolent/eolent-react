import type { Access, Requirement } from "./access.ts";
import { isValidName } from "./access.ts";
import { moduleNamePattern, moduleOf } from "./names.ts";

/** A route a module contributes. `component` is whatever the shell renders (a React component, a lazy loader); the registry never calls it. */
export interface RouteDefinition<TComponent = unknown> extends Requirement {
  /** Unique across all modules, for example `widgets.list`. */
  readonly id: string;
  /**
   * The path inside the shell, starting with `/` and without a trailing slash (except the root). A segment that starts with `:` is a parameter (`/invoices/:id`): it matches any one segment, and the
   * value (URL-decoded) is given to the page by name. A static segment wins over a parameter at the same place.
   */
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
  /**
   * The section of the menu the item belongs to, a lowercase id such as `sales` or `settings` shared by all modules (the shell shows the heading `shell.group.<id>`). Items of one group are listed together,
   * and the groups follow each other in the order of their first item; an item without a group is listed before the groups.
   */
  readonly group?: string;
}

/** A "+ Create" entry a module contributes: a click goes to the list page of the route and asks it to open its create dialog (`?new=1`). `label` is a localization key. */
export interface CreateDefinition extends Requirement {
  readonly id: string;
  readonly label: string;
  /** The `id` of one of the registry's routes: a list page without parameters in its path. */
  readonly route: string;
}

/** A record a search found: where it opens and how it is shown. */
export interface SearchResult {
  /** Unique within the search that found it. */
  readonly id: string;
  readonly label: string;
  /** A second, quieter line of text (a number, an e-mail), or none. */
  readonly detail?: string | undefined;
  /** The path of the page of the record, for example `/companies/42`. */
  readonly path: string;
}

/** Looks for records by what the user typed; it must stop when `signal` aborts (the user typed on). */
export type RecordSearch = (query: string, signal: AbortSignal) => Promise<readonly SearchResult[]>;

/** A search a module contributes to the "Go to" palette, so a record (a company, an invoice) is found by name from anywhere. */
export interface SearchDefinition extends Requirement {
  /** Unique across all modules, for example `parties.companies`. */
  readonly id: string;
  /** A localization key: the heading of the results in the palette. */
  readonly label: string;
  /**
   * A React hook that returns the search function (it reads the module's API client from the context). The function it returns must keep its identity between renders (`useCallback`), or the palette would
   * search again after every render.
   */
  readonly useSearch: () => RecordSearch;
}

/** What a frontend module registers: the counterpart of a backend module's manifest. */
export interface ModuleRegistration<TComponent = unknown> {
  /** The PascalCase module name, the same as in its manifest, for example `Widgets`. */
  readonly name: string;
  readonly routes?: readonly RouteDefinition<TComponent>[];
  readonly menu?: readonly MenuItemDefinition[];
  readonly search?: readonly SearchDefinition[];
  readonly create?: readonly CreateDefinition[];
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
  /** The "+ Create" entries, in registration order; with an access, only those the caller may use (and whose route the caller may see). */
  creates(access?: Access): readonly CreateDefinition[];
  /** The record searches of the palette, in registration order; with an access, only those the caller may use. */
  searches(access?: Access): readonly SearchDefinition[];
  /** The route that serves a path, if any. */
  routeAt(path: string): RouteDefinition<TComponent> | undefined;
  /** The route that serves a path with the values of its parameters (`{ id: "42" }` for `/invoices/42` served by `/invoices/:id`), if any. */
  matchRoute(path: string): RouteMatch<TComponent> | undefined;
}

/** A route and the parameters its path took from the requested path. */
export interface RouteMatch<TComponent = unknown> {
  readonly route: RouteDefinition<TComponent>;
  readonly params: Readonly<Record<string, string>>;
}

// A path is lowercase segments; a segment may instead be a parameter, `:name`.
const pathPattern = /^\/(([a-z0-9-]+|:[a-z][a-zA-Z0-9]*)(\/([a-z0-9-]+|:[a-z][a-zA-Z0-9]*))*)?$/;

/** The path with every parameter replaced by `:`, so `/a/:x` and `/a/:y` are seen to serve the same requests. */
function shapeOf(path: string): string {
  return path
    .split("/")
    .map((segment) => (segment.startsWith(":") ? ":" : segment))
    .join("/");
}

function decode(segment: string): string | undefined {
  try {
    return decodeURIComponent(segment);
  } catch {
    return undefined;
  }
}

/** Orders two patterns of the same length (patterns are sorted by length first, so only ones that can fit one path are compared): a static segment beats a parameter at the first place they differ. */
function moreSpecific(a: string, b: string): number {
  const left = a.split("/");
  const right = b.split("/");
  for (const [index, segment] of left.entries()) {
    const other = right[index] ?? "";
    const leftParam = segment.startsWith(":");
    const rightParam = other.startsWith(":");
    if (leftParam !== rightParam) {
      return leftParam ? 1 : -1;
    }
  }
  return 0;
}

/** The parameters of `path` if it fits the pattern, `undefined` if not. */
function matchPattern(pattern: string, path: string): Record<string, string> | undefined {
  const wanted = pattern.split("/");
  const actual = path.split("/");
  if (wanted.length !== actual.length) {
    return undefined;
  }
  const params: Record<string, string> = {};
  for (const [index, segment] of wanted.entries()) {
    const value = actual[index] ?? "";
    if (segment.startsWith(":")) {
      const decoded = value === "" ? undefined : decode(value);
      if (decoded === undefined) {
        return undefined;
      }
      params[segment.slice(1)] = decoded;
    } else if (segment !== value) {
      return undefined;
    }
  }
  return params;
}

/** Creates an empty registry. A shell holds one; each frontend module registers into it once at start-up. */
export function createModuleRegistry<TComponent = unknown>(): ModuleRegistry<TComponent> {
  const modules: string[] = [];
  const routes = new Map<string, RouteDefinition<TComponent>>();
  // The route of each path pattern, and of each pattern's shape (parameters made equal), which is what clashes.
  const paths = new Map<string, string>();
  const shapes = new Map<string, string>();
  const menu = new Map<string, MenuItemDefinition>();
  const searches = new Map<string, SearchDefinition>();
  const creates = new Map<string, CreateDefinition>();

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

  function match(path: string): RouteMatch<TComponent> | undefined {
    // A path without parameters first, then the patterns. Of two patterns that fit, the one with a static segment at the first place where they differ wins; patterns of another length cannot both fit.
    const exact = paths.get(path);
    const exactRoute = exact === undefined || path.includes(":") ? undefined : routes.get(exact);
    if (exactRoute !== undefined) {
      return { route: exactRoute, params: {} };
    }
    const patterns = [...paths.keys()]
      .filter((pattern) => pattern.includes(":"))
      .sort((a, b) => a.split("/").length - b.split("/").length || moreSpecific(a, b));
    for (const pattern of patterns) {
      const params = matchPattern(pattern, path);
      const id = paths.get(pattern);
      const route = id === undefined ? undefined : routes.get(id);
      if (params !== undefined && route !== undefined) {
        return { route, params };
      }
    }
    return undefined;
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
      const newShapes = new Map<string, string>();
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
        const shape = shapeOf(route.path);
        const clash = shapes.get(shape) ?? newShapes.get(shape);
        if (clash !== undefined) {
          throw new RegistryError(
            `${what} has the path "${route.path}", which route ${clash} already serves.`,
          );
        }
        checkRequirement(module.name, what, route);
        newRoutes.set(route.id, route);
        newPaths.set(route.path, route.id);
        newShapes.set(shape, route.id);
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
        if (item.group !== undefined && !/^[a-z][a-z0-9-]*$/.test(item.group)) {
          throw new RegistryError(`${what} has the group "${item.group}", which is not a lowercase id.`);
        }
        checkRequirement(module.name, what, item);
        newMenu.set(item.id, item);
      }
      const newSearches = new Map<string, SearchDefinition>();
      for (const search of module.search ?? []) {
        const what = `Search ${search.id} of ${module.name}`;
        if (searches.has(search.id) || newSearches.has(search.id)) {
          throw new RegistryError(`${what} is already registered.`);
        }
        checkRequirement(module.name, what, search);
        newSearches.set(search.id, search);
      }
      const newCreates = new Map<string, CreateDefinition>();
      for (const entry of module.create ?? []) {
        const what = `Create entry ${entry.id} of ${module.name}`;
        if (creates.has(entry.id) || newCreates.has(entry.id)) {
          throw new RegistryError(`${what} is already registered.`);
        }
        const target = routes.get(entry.route) ?? newRoutes.get(entry.route);
        if (target === undefined) {
          throw new RegistryError(`${what} points to route ${entry.route}, which is not registered.`);
        }
        if (target.path.includes(":")) {
          throw new RegistryError(`${what} points to route ${entry.route}, whose path has parameters.`);
        }
        checkRequirement(module.name, what, entry);
        newCreates.set(entry.id, entry);
      }
      modules.push(module.name);
      newCreates.forEach((entry, id) => creates.set(id, entry));
      newSearches.forEach((search, id) => searches.set(id, search));
      newRoutes.forEach((route, id) => routes.set(id, route));
      newPaths.forEach((id, path) => paths.set(path, id));
      newShapes.forEach((id, shape) => shapes.set(shape, id));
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
    creates: (access) =>
      [...creates.values()].filter(
        (entry) =>
          access === undefined || (access.allows(entry) && access.allows(routes.get(entry.route) ?? {})),
      ),
    searches: (access) =>
      [...searches.values()].filter((search) => access === undefined || access.allows(search)),
    routeAt: (path) => match(path)?.route,
    matchRoute: (path) => match(path),
  };
}
