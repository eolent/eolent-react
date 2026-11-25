import { useEffect, useState } from "react";
import type { ComponentType, MouseEvent, ReactNode } from "react";
import type { Access, AuthUser, ModuleRegistry } from "@eolent/core";
import { Alert, AlertDescription, AlertTitle, Button, Spinner, cn } from "@eolent/ui";
import { useT } from "./i18n.tsx";
import { ErrorBoundary } from "./problem.tsx";

export interface ShellProps {
  /** The routes and menu of the installed frontend modules. */
  readonly registry: ModuleRegistry<ComponentType>;
  /** The caller's access, or null while it loads (a spinner shows). */
  readonly access: Access | null;
  /** The current path, from the application's router. */
  readonly path: string;
  /** Called when the user picks a menu entry; the application's router navigates. */
  readonly onNavigate: (path: string) => void;
  readonly user?: AuthUser | undefined;
  readonly onSignOut?: (() => void) | undefined;
  /** Controls for the application's own preferences (language, theme), shown in the header before the user. */
  readonly actions?: ReactNode;
  /** The product name in the header. */
  readonly title: string;
  /** Called with every error the page's error boundary catches. */
  readonly onError?: ((error: unknown) => void) | undefined;
}

function isPlainClick(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** The admin shell: a header with the user, a menu built from the registry for what the caller may see, and the page of the current path with an access check and an error boundary. */
export function Shell(props: ShellProps): ReactNode {
  const t = useT();
  const { registry, access, path } = props;
  const menu = access === null ? [] : registry.menu(access);
  const routes = new Map(registry.routes().map((route) => [route.id, route]));
  const route = registry.routeAt(path);
  // The document title is the label of the menu entry of the route (the entry may be one the caller cannot see, so the whole menu is read); a path without an entry keeps the product name alone.
  const entry = route === undefined ? undefined : registry.menu().find((item) => item.route === route.id);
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
  // On a narrow screen the menu is a drawer that a button in the header opens; it closes after a choice, on Escape and on a click outside.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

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
      <ErrorBoundary key={path} onError={props.onError}>
        <Page />
      </ErrorBoundary>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:ring-2 focus:ring-ring"
      >
        {t("shell.skipToContent")}
      </a>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border px-3 py-2 md:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="md:hidden"
            aria-expanded={menuOpen}
            aria-controls="shell-menu"
            onClick={() => {
              setMenuOpen(!menuOpen);
            }}
          >
            {t("shell.menu.toggle")}
          </Button>
          <strong className="truncate">{props.title}</strong>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm md:gap-3">
          {props.actions}
          {props.user === undefined ? null : (
            <span className="hidden min-w-0 truncate sm:inline" title={props.user.name ?? props.user.subject}>
              {t("shell.signedInAs", { name: props.user.name ?? props.user.subject })}
            </span>
          )}
          {props.onSignOut === undefined ? null : (
            <Button variant="outline" size="sm" onClick={props.onSignOut}>
              {t("shell.signOut")}
            </Button>
          )}
        </div>
      </header>
      <div className="relative flex flex-1">
        {menuOpen ? (
          <div
            aria-hidden="true"
            className="fixed inset-0 z-30 bg-foreground/30 md:hidden"
            onClick={() => {
              setMenuOpen(false);
            }}
          />
        ) : null}
        <nav
          id="shell-menu"
          aria-label={t("shell.menu")}
          className={cn(
            "w-56 shrink-0 border-r border-border bg-background p-3",
            menuOpen
              ? "fixed inset-y-0 left-0 z-40 block overflow-y-auto shadow-lg md:static md:shadow-none"
              : "hidden md:block",
          )}
        >
          <ul className="flex flex-col gap-1">
            {menu.map((item) => {
              const target = routes.get(item.route);
              if (target === undefined) {
                return null;
              }
              const current = target.path === path;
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
                      setMenuOpen(false);
                      if (isPlainClick(event)) {
                        event.preventDefault();
                        props.onNavigate(target.path);
                      }
                    }}
                  >
                    {t(item.label)}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
        <main id="main" tabIndex={-1} className="min-w-0 flex-1 p-3 focus:outline-none md:p-6">
          {page}
        </main>
      </div>
    </div>
  );
}
