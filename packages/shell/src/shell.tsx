import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, MouseEvent, ReactNode } from "react";
import type { Access, AuthUser, MenuItemDefinition, ModuleRegistry } from "@eolent/core";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  AppBody,
  AppFrame,
  AppHeader,
  AppMain,
  AppNav,
  AppNavGroup,
  AppNavLink,
  AppNavNote,
  AppNavToggle,
  Button,
  ConfirmDialog,
  Kbd,
  SkipLink,
  Spinner,
} from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { ErrorBoundary } from "./problem.tsx";
import { CommandPalette } from "./palette.tsx";
import { RouteProvider } from "./router.tsx";
import type { NavigateOptions } from "./router.tsx";
import { ToastProvider } from "./toast.tsx";
import { useUnsavedRegistry } from "./unsaved.tsx";
import { UserMenu } from "./user-menu.tsx";
import { NewVersionNotice, useNewVersion } from "./version.tsx";
import type { VersionCheck } from "./version.tsx";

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
  /** Tells a person with the page open that a new version was deployed (a notice with Reload, never a reload by itself). The web template passes its build id; without it nothing is checked. */
  readonly versionCheck?: VersionCheck | undefined;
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

/** Whether `path` is the address `base` or lies under it (`/invoices/42` is under `/invoices`; `/invoicesx` is not). */
function isUnder(base: string, path: string): boolean {
  return path === base || path.startsWith(base.endsWith("/") ? base : `${base}/`);
}

/** The address of the menu entry that is current for `path`: the longest entry address the path is at or under, so a parent entry (`/approvals`) is not current on the page of a more specific entry (`/approvals/flows`), while a nested route without an entry of its own keeps its parent current. Undefined when no entry matches. */
function currentEntryPath(entryPaths: readonly string[], path: string): string | undefined {
  let best: string | undefined;
  for (const entryPath of entryPaths) {
    if (isUnder(entryPath, path) && (best === undefined || entryPath.length > best.length)) {
      best = entryPath;
    }
  }
  return best;
}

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
  const newVersion = useNewVersion(props.versionCheck);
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
  // The tenant's name only tells people apart when there are several tenants; a single-tenant deployment (hub ADR 0017) shows none.
  const tenantName = access === null || access.isSingleTenant ? undefined : access.tenantName;
  const sections = menuSections(menu);
  const routes = new Map(registry.routes().map((route) => [route.id, route]));
  const currentPath = currentEntryPath(
    menu.flatMap((item) => {
      const target = routes.get(item.route);
      return target === undefined ? [] : [target.path];
    }),
    path,
  );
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
        <AppFrame>
          <SkipLink href="#main" inert={menuOpen}>
            {t("shell.skipToContent")}
          </SkipLink>
          <AppHeader
            inert={menuOpen}
            menuButton={
              <AppNavToggle
                ref={toggleRef}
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
              </AppNavToggle>
            }
            title={props.title}
            subtitle={tenantName}
            actions={
              <>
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
                    <Kbd>{t(onMac() ? "shell.palette.shortcutMac" : "shell.palette.shortcut")}</Kbd>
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
                  <UserMenu user={props.user} tenantName={tenantName} onSignOut={props.onSignOut}>
                    {props.actions}
                  </UserMenu>
                )}
              </>
            }
          />
          <AppBody>
            <AppNav
              ref={navRef}
              id="shell-menu"
              aria-label={t("shell.menu")}
              open={menuOpen}
              onClose={() => {
                closeMenu("toggle");
              }}
            >
              {props.user === undefined ? null : (
                <AppNavNote>
                  {t("shell.signedInAs", { name: props.user.name ?? props.user.subject })}
                </AppNavNote>
              )}
              {sections.map((section) => (
                <AppNavGroup
                  key={section.group ?? ""}
                  label={section.group === undefined ? undefined : t(`shell.group.${section.group}`)}
                >
                  {section.items.map((item) => {
                    const target = routes.get(item.route);
                    if (target === undefined) {
                      return null;
                    }
                    // A record of a page (`/invoices/42`) keeps its menu entry (`/invoices`) current, unless a more specific entry (`/invoices/drafts`) matches the path.
                    const current = target.path === currentPath;
                    return (
                      <AppNavLink
                        key={item.id}
                        href={target.path}
                        current={current}
                        onClick={(event) => {
                          closeMenu("page");
                          if (isPlainClick(event)) {
                            event.preventDefault();
                            go(target.path);
                          }
                        }}
                      >
                        {t(item.label)}
                      </AppNavLink>
                    );
                  })}
                </AppNavGroup>
              ))}
            </AppNav>
            <AppMain id="main" tabIndex={-1} inert={menuOpen}>
              {newVersion.available ? (
                <NewVersionNotice
                  onReload={
                    props.versionCheck?.reload ??
                    (() => {
                      window.location.reload();
                    })
                  }
                  onDismiss={newVersion.dismiss}
                />
              ) : null}
              {page}
            </AppMain>
          </AppBody>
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
        </AppFrame>
      </ToastProvider>
    </unsaved.Provider>
  );
}
