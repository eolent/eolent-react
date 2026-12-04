import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, MouseEvent, ReactNode } from "react";
import type { Access, AuthUser, MenuItemDefinition, ModuleRegistry } from "@eolent/core";
import { Alert, AlertDescription, AlertTitle, Button, ConfirmDialog, Spinner, cn } from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { ErrorBoundary } from "./problem.tsx";
import { CommandPalette } from "./palette.tsx";
import { RouteProvider } from "./router.tsx";
import type { NavigateOptions } from "./router.tsx";
import { ToastProvider } from "./toast.tsx";
import { useUnsavedRegistry } from "./unsaved.tsx";
import { UserMenu } from "./user-menu.tsx";

export interface ShellProps {
  /** The routes and menu of the installed frontend modules. */
  readonly registry: ModuleRegistry<ComponentType>;
  /** The caller's access, or null while it loads (a spinner shows). */
  readonly access: Access | null;
  /** The current path, from the application's router. */
  readonly path: string;
  /** The query string of the current address (`?q=acme`, or empty). Give it so that the filters of a list page are kept in the address (`useSearchState`); without it they are plain state of the page. */
  readonly search?: string | undefined;
  /** Called when the user picks a menu entry, or a page moves (a record opens, a filter changes); the application's router navigates, and replaces the history entry when `options.replace` is set. The path may have a query string. */
  readonly onNavigate: (path: string, options?: NavigateOptions) => void;
  readonly user?: AuthUser | undefined;
  readonly onSignOut?: (() => void) | undefined;
  /** Controls for the application's own preferences (language, theme): they sit in the person's menu (the header itself when nobody is signed in). */
  readonly actions?: ReactNode;
  /** The product name in the header. */
  readonly title: string;
  /** Called with every error the page's error boundary catches. */
  readonly onError?: ((error: unknown) => void) | undefined;
}

interface MenuSection {
  /** The id of the group, or `undefined` for the entries that have none. */
  readonly group: string | undefined;
  readonly items: readonly MenuItemDefinition[];
}

/** The menu in sections: the entries without a group first, then each group in the order of its first entry, the entries of a group together in the order they came. */
function menuSections(menu: readonly MenuItemDefinition[]): readonly MenuSection[] {
  const groups = new Map<string | undefined, MenuItemDefinition[]>([[undefined, []]]);
  for (const item of menu) {
    const items = groups.get(item.group) ?? [];
    items.push(item);
    groups.set(item.group, items);
  }
  return [...groups].filter(([, items]) => items.length > 0).map(([group, items]) => ({ group, items }));
}

const componentKeys = new WeakMap<object, number>();
let componentCount = 0;

/** A key that is the same for the same component and differs between components. */
function componentKey(component: ComponentType): number {
  let key = componentKeys.get(component);
  if (key === undefined) {
    componentCount += 1;
    key = componentCount;
    componentKeys.set(component, key);
  }
  return key;
}

/** Whether the shortcut hint is Cmd + K (Apple devices) rather than Ctrl + K; both open the palette. A best-effort guess from `navigator.platform` (deprecated, but the one source every browser has). */
function onMac(): boolean {
  return typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** The admin shell: a header with the user, a menu built from the registry for what the caller may see, and the page of the current path with an access check and an error boundary. */
export function Shell(props: ShellProps): ReactNode {
  const t = useT();
  const { registry, access, path, onNavigate } = props;
  // A move that would leave a page with unsaved input asks first (`useUnsavedChanges`); typing into a filter replaces the entry and is never held.
  const unsaved = useUnsavedRegistry();
  const [leaving, setLeaving] = useState<
    { readonly path: string; readonly options?: NavigateOptions } | undefined
  >(undefined);
  const go = useCallback(
    (target: string, options?: NavigateOptions) => {
      if (unsaved.hasUnsaved() && options?.replace !== true) {
        setLeaving(options === undefined ? { path: target } : { path: target, options });
        return;
      }
      if (options === undefined) {
        onNavigate(target);
      } else {
        onNavigate(target, options);
      }
    },
    [unsaved, onNavigate],
  );
  const menu = access === null ? [] : registry.menu(access);
  const sections = menuSections(menu);
  const routes = new Map(registry.routes().map((route) => [route.id, route]));
  const matched = registry.matchRoute(path);
  const route = matched?.route;
  // The document title is the label of the menu entry of the route (the entry may be one the caller cannot see, so the whole menu is read); a path without an entry keeps the product name alone.
  const entry =
    route === undefined
      ? undefined
      : (registry.menu().find((item) => item.route === route.id) ??
        // A record route (`/invoices/:id`) is served by the component of its list page, whose entry names it.
        registry.menu().find((item) => routes.get(item.route)?.component === route.component));
  const pageTitle = entry === undefined ? undefined : t(entry.label);
  const documentTitle = pageTitle === undefined ? props.title : `${pageTitle} · ${props.title}`;
  useEffect(() => {
    const before = document.title;
    document.title = documentTitle;
    // When the shell goes away (the application shows its sign-in page) the title it set must not stay.
    return () => {
      document.title = before;
    };
  }, [documentTitle]);
  // On a narrow screen the menu is a drawer that a button in the header opens. It closes after a choice, on Escape, on a click outside and when the screen grows to desktop width. While it is open the rest of the page is inert, so Tab cannot reach what the overlay hides; focus moves into the drawer on opening and back to the toggle (or, after a choice, to the page) on closing.
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const focusAfterClose = useRef<"toggle" | "page" | undefined>(undefined);
  const closeMenu = useCallback((focus: "toggle" | "page" | undefined) => {
    focusAfterClose.current = focus;
    setMenuOpen(false);
  }, []);
  useEffect(() => {
    if (menuOpen) {
      navRef.current?.querySelector("a")?.focus();
      return;
    }
    if (focusAfterClose.current === "toggle") {
      toggleRef.current?.focus();
    } else if (focusAfterClose.current === "page") {
      document.getElementById("main")?.focus();
    }
    focusAfterClose.current = undefined;
  }, [menuOpen]);
  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        closeMenu("toggle");
      }
    };
    document.addEventListener("keydown", onKey);
    const wide =
      typeof window.matchMedia === "function" ? window.matchMedia("(min-width: 768px)") : undefined;
    const onResize = (): void => {
      if (wide?.matches === true) {
        closeMenu(undefined);
      }
    };
    wide?.addEventListener("change", onResize);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide?.removeEventListener("change", onResize);
    };
  }, [menuOpen, closeMenu]);

  // "Go to": Ctrl or Cmd + K opens the palette of the pages the caller may open.
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  // Memoized: the palette runs its searches again when the list changes, and the list only changes with the caller's access.
  const searches = useMemo(() => (access === null ? [] : registry.searches(access)), [registry, access]);
  // "+ Create": the entries the caller may use, each one a list page that opens its create dialog when it is reached with `?new=1`.
  const [createOpen, setCreateOpen] = useState(false);
  // A host that gives no query string (no `search` prop) cannot carry `?new=1`: the shell remembers which page is to open its dialog.
  const [createPath, setCreatePath] = useState<string | undefined>(undefined);
  const clearCreate = useCallback(() => {
    setCreatePath(undefined);
  }, [setCreatePath]);
  const createEntries = (access === null ? [] : registry.creates(access)).flatMap((entry) => {
    const target = routes.get(entry.route);
    return target === undefined
      ? []
      : [{ id: entry.id, label: t(entry.label), path: `${target.path}?new=1` }];
  });
  const paletteEntries = menu.flatMap((item) => {
    const target = routes.get(item.route);
    return target === undefined
      ? []
      : [
          {
            id: item.id,
            label: t(item.label),
            group: item.group === undefined ? undefined : t(`shell.group.${item.group}`),
            path: target.path,
          },
        ];
  });

  let page: ReactNode;
  if (access === null) {
    page = <Spinner label={t("shell.loading")} />;
  } else if (route === undefined) {
    page = (
      <Alert>
        <AlertTitle>{t("shell.notFound.title")}</AlertTitle>
        <AlertDescription>{t("shell.notFound.detail", { path })}</AlertDescription>
      </Alert>
    );
  } else if (!access.allows(route)) {
    page = (
      <Alert variant="destructive">
        <AlertTitle>{t("shell.forbidden.title")}</AlertTitle>
        <AlertDescription>{t("shell.forbidden.detail")}</AlertDescription>
      </Alert>
    );
  } else {
    const Page = route.component;
    page = (
      // The boundary starts afresh for another page, and clears a shown error for another record of the same page (`/invoices` and `/invoices/:id` share their component, so the page's state, such as a list's filters, stays).
      <ErrorBoundary key={componentKey(Page)} resetKey={path} onError={props.onError}>
        <RouteProvider
          path={path}
          search={props.search}
          params={matched?.params ?? {}}
          navigate={go}
          createRequested={createPath !== undefined && createPath === path}
          clearCreate={clearCreate}
        >
          <Page />
        </RouteProvider>
      </ErrorBoundary>
    );
  }

  return (
    <unsaved.Provider value={unsaved.registry}>
      <ToastProvider>
        <div className="flex min-h-screen flex-col bg-background text-foreground">
          <a
            href="#main"
            inert={menuOpen}
            className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:ring-2 focus:ring-ring"
          >
            {t("shell.skipToContent")}
          </a>
          <header
            inert={menuOpen}
            className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-3 py-2 md:px-4"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Button
                ref={toggleRef}
                variant="outline"
                size="sm"
                className="md:hidden"
                aria-expanded={menuOpen}
                aria-controls="shell-menu"
                onClick={() => {
                  if (menuOpen) {
                    closeMenu("toggle");
                  } else {
                    setMenuOpen(true);
                  }
                }}
              >
                {t("shell.menu.toggle")}
              </Button>
              <strong className="truncate">{props.title}</strong>
              {props.access?.tenantName === undefined ? null : (
                <span
                  className="hidden truncate text-muted-foreground sm:inline"
                  title={props.access.tenantName}
                >
                  {props.access.tenantName}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm md:gap-3">
              {menu.length === 0 ? null : (
                <Button
                  variant="outline"
                  size="sm"
                  aria-keyshortcuts="Control+K Meta+K"
                  onClick={() => {
                    setPaletteOpen(true);
                  }}
                >
                  {t("shell.palette.open")}
                  <kbd className="hidden rounded border border-border px-1 text-[10px] text-muted-foreground sm:inline">
                    {t(onMac() ? "shell.palette.shortcutMac" : "shell.palette.shortcut")}
                  </kbd>
                </Button>
              )}
              {createEntries.length === 0 ? null : (
                <Button
                  size="sm"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setCreateOpen(true);
                  }}
                >
                  {t("shell.create.open")}
                </Button>
              )}
              {props.user === undefined ? (
                <>
                  {props.actions}
                  {props.onSignOut === undefined ? null : (
                    <Button variant="outline" size="sm" onClick={props.onSignOut}>
                      {t("shell.signOut")}
                    </Button>
                  )}
                </>
              ) : (
                <UserMenu user={props.user} tenantName={props.access?.tenantName} onSignOut={props.onSignOut}>
                  {props.actions}
                </UserMenu>
              )}
            </div>
          </header>
          <div className="relative flex flex-1">
            {menuOpen ? (
              <div
                aria-hidden="true"
                className="fixed inset-0 z-30 bg-foreground/30 md:hidden"
                onClick={() => {
                  closeMenu("toggle");
                }}
              />
            ) : null}
            <nav
              ref={navRef}
              id="shell-menu"
              aria-label={t("shell.menu")}
              className={cn(
                "w-56 shrink-0 border-r border-border bg-background p-3",
                menuOpen
                  ? "fixed inset-y-0 left-0 z-40 block overflow-y-auto shadow-lg md:static md:shadow-none"
                  : "hidden md:block",
              )}
            >
              {props.user === undefined ? null : (
                <p className="mb-2 truncate px-3 text-xs text-muted-foreground md:hidden">
                  {t("shell.signedInAs", { name: props.user.name ?? props.user.subject })}
                </p>
              )}
              {sections.map((section) => {
                const headingId = section.group === undefined ? undefined : `shell-menu-${section.group}`;
                return (
                  <div
                    key={section.group ?? ""}
                    role={section.group === undefined ? undefined : "group"}
                    aria-labelledby={headingId}
                    className={section.group === undefined ? undefined : "mt-4"}
                  >
                    {section.group === undefined ? null : (
                      <p
                        id={headingId}
                        className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground"
                      >
                        {t(`shell.group.${section.group}`)}
                      </p>
                    )}
                    <ul className="flex flex-col gap-1">
                      {section.items.map((item) => {
                        const target = routes.get(item.route);
                        if (target === undefined) {
                          return null;
                        }
                        // A record of a page (`/invoices/42`) keeps its menu entry (`/invoices`) current.
                        const current = target.path === path || path.startsWith(`${target.path}/`);
                        return (
                          <li key={item.id}>
                            <a
                              href={target.path}
                              aria-current={current ? "page" : undefined}
                              className={cn(
                                "block rounded-md px-3 py-2 text-sm hover:bg-muted",
                                current && "bg-muted font-medium",
                              )}
                              onClick={(event) => {
                                closeMenu("page");
                                if (isPlainClick(event)) {
                                  event.preventDefault();
                                  go(target.path);
                                }
                              }}
                            >
                              {t(item.label)}
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </nav>
            <main
              id="main"
              tabIndex={-1}
              inert={menuOpen}
              className="min-w-0 flex-1 p-3 focus:outline-none md:p-6"
            >
              {page}
            </main>
          </div>
          <CommandPalette
            open={paletteOpen}
            entries={paletteEntries}
            searches={searches}
            onClose={() => {
              setPaletteOpen(false);
            }}
            onChoose={go}
          />
          <CommandPalette
            open={createOpen}
            entries={createEntries}
            texts={{
              title: "shell.create.title",
              placeholder: "shell.create.placeholder",
              empty: "shell.create.empty",
            }}
            onClose={() => {
              setCreateOpen(false);
            }}
            onChoose={(target) => {
              if (props.search === undefined) {
                const bare = target.split("?")[0] ?? target;
                setCreatePath(bare);
                go(bare);
              } else {
                go(target);
              }
            }}
          />
          <ConfirmDialog
            open={leaving !== undefined}
            title={t("shell.unsaved.title")}
            confirmLabel={t("shell.unsaved.leave")}
            cancelLabel={t("shell.unsaved.stay")}
            destructive
            onCancel={() => {
              setLeaving(undefined);
              setCreatePath(undefined);
            }}
            onConfirm={() => {
              const target = leaving;
              setLeaving(undefined);
              if (target !== undefined) {
                if (target.options === undefined) {
                  onNavigate(target.path);
                } else {
                  onNavigate(target.path, target.options);
                }
              }
            }}
          >
            {t("shell.unsaved.detail")}
          </ConfirmDialog>
        </div>
      </ToastProvider>
    </unsaved.Provider>
  );
}
