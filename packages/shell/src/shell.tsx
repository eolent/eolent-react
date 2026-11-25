import { useEffect } from "react";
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
  // The title of the page is the label of its menu entry (the entry may be one the caller cannot see, so the whole menu is read); a path without an entry keeps the product name alone.
  const entry = route === undefined ? undefined : registry.menu().find((item) => item.route === route.id);
  const pageTitle = entry === undefined ? undefined : t(entry.label);
  const documentTitle = pageTitle === undefined ? props.title : `${pageTitle} · ${props.title}`;
  useEffect(() => {
    document.title = documentTitle;
  }, [documentTitle]);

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
      <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
        <strong>{props.title}</strong>
        <div className="flex min-w-0 items-center gap-3 text-sm">
          {props.actions}
          {props.user === undefined ? null : (
            <span className="min-w-0 truncate" title={props.user.name ?? props.user.subject}>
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
      <div className="flex flex-1">
        <nav aria-label={t("shell.menu")} className="w-56 border-r border-border p-3">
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
        <main id="main" tabIndex={-1} className="flex-1 p-6 focus:outline-none">
          {pageTitle === undefined ? null : <h1 className="sr-only">{pageTitle}</h1>}
          {page}
        </main>
      </div>
    </div>
  );
}
