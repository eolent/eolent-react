import { useCallback, useEffect, useState } from "react";
import type { ReactNode, SyntheticEvent } from "react";
import { ApiError } from "@eolent/api-client";
import type { Client, Problem } from "@eolent/api-client";
import { createModuleRegistry } from "@eolent/core";
import { Allowed } from "@eolent/core/react";
import type { ModuleRegistry } from "@eolent/core";
import { ProblemAlert, useCulture, useT } from "@eolent/shell";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Spinner,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@eolent/ui";
import type { ComponentType } from "react";
import { platformModules } from "./platform.tsx";

/** The backend client for the pages below, set once a user is signed in. */
let client: Client | undefined;
export function getClient(): Client {
  if (client === undefined) {
    throw new Error("No backend client: sign in first.");
  }
  return client;
}
export function setClient(next: Client | undefined): void {
  client = next;
}

type Loaded<T> = { state: "loading" } | { state: "done"; value: T } | { state: "failed"; problem: Problem };

function problemOf(error: unknown): Problem {
  if (error instanceof ApiError) {
    return error.problem;
  }
  return {
    type: "urn:eolent:error:Eolent.Unexpected",
    title: "",
    status: 0,
    code: "Eolent.Unexpected",
    traceId: "",
  };
}

/** Runs a loader whenever `version` changes and keeps its result, its failure or "loading". */
function useLoaded<T>(load: () => Promise<T>, version: number): Loaded<T> {
  const [result, setResult] = useState<Loaded<T>>({ state: "loading" });
  useEffect(() => {
    let current = true;
    load().then(
      (value) => {
        if (current) {
          setResult({ state: "done", value });
        }
      },
      (error: unknown) => {
        if (current) {
          setResult({ state: "failed", problem: problemOf(error) });
        }
      },
    );
    return () => {
      current = false;
    };
  }, [load, version]);
  return result;
}

function WidgetsPage(): ReactNode {
  const t = useT();
  const culture = useCulture();
  const api = getClient();
  const [version, setVersion] = useState(0);
  const [name, setName] = useState("");
  const [failure, setFailure] = useState<Problem | undefined>();
  const [pending, setPending] = useState(false);
  const load = useCallback(() => api.get("/api/v1/widgets", { query: { limit: 50 } }), [api]);
  const widgets = useLoaded(load, version);

  async function create(event: SyntheticEvent): Promise<void> {
    event.preventDefault();
    if (pending) {
      return;
    }
    setPending(true);
    setFailure(undefined);
    try {
      await api.post("/api/v1/widgets", { body: { name } });
      setName("");
      setVersion((v) => v + 1);
    } catch (error) {
      setFailure(problemOf(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack gap="xl">
      <Allowed permission="Widgets.Widgets.Create">
        <Card>
          <CardHeader>
            <CardTitle as="h2">{t("sample.widgets.new")}</CardTitle>
          </CardHeader>
          <CardContent>
            {/* The field and its button on one line, lined up at their bottom edge; a refusal of the backend under them. */}
            <Stack gap="lg">
              <form
                onSubmit={(event) => {
                  void create(event);
                }}
              >
                <Stack direction="horizontal" gap="md" align="end">
                  <FormField htmlFor="widget-name" label={t("sample.widgets.name")}>
                    <Input
                      id="widget-name"
                      value={name}
                      onChange={(event) => {
                        setName(event.target.value);
                      }}
                      aria-invalid={failure !== undefined}
                    />
                  </FormField>
                  <Button type="submit" disabled={pending}>
                    {t("sample.widgets.create")}
                  </Button>
                </Stack>
              </form>
              {failure === undefined ? null : <ProblemAlert problem={failure} />}
            </Stack>
          </CardContent>
        </Card>
      </Allowed>
      <Card>
        <CardHeader>
          <CardTitle as="h1">{t("sample.widgets.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {widgets.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
          {widgets.state === "failed" ? <ProblemAlert problem={widgets.problem} /> : null}
          {widgets.state === "done" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sample.widgets.name")}</TableHead>
                  <TableHead>{t("sample.widgets.created")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {widgets.value.items.map((widget) => (
                  <TableRow key={widget.id}>
                    <TableCell>{widget.name}</TableCell>
                    <TableCell>{new Date(widget.createdAt).toLocaleString(culture)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>
    </Stack>
  );
}

function AuditPage(): ReactNode {
  const t = useT();
  const culture = useCulture();
  const api = getClient();
  const load = useCallback(() => api.get("/api/v1/audit-logs", { query: { limit: 50 } }), [api]);
  const entries = useLoaded(load, 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle as="h1">{t("sample.audit.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {entries.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
        {entries.state === "failed" ? <ProblemAlert problem={entries.problem} /> : null}
        {entries.state === "done" ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("sample.audit.when")}</TableHead>
                <TableHead>{t("sample.audit.kind")}</TableHead>
                <TableHead>{t("sample.audit.operation")}</TableHead>
                <TableHead>{t("sample.audit.outcome")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.value.items.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{new Date(entry.occurredAt).toLocaleString(culture)}</TableCell>
                  <TableCell>{entry.kind}</TableCell>
                  <TableCell>{entry.operation}</TableCell>
                  <TableCell>{entry.outcome}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** The routes and menu of the two frontend modules of the sample, registered the way any module registers. */
export function createSampleRegistry(): ModuleRegistry<ComponentType> {
  const registry = createModuleRegistry<ComponentType>();
  registry.register({
    name: "Widgets",
    routes: [
      { id: "widgets.list", path: "/widgets", component: WidgetsPage, permission: "Widgets.Widgets.Read" },
    ],
    menu: [
      {
        id: "widgets.menu",
        label: "sample.widgets.menu",
        route: "widgets.list",
        order: 10,
        permission: "Widgets.Widgets.Read",
      },
    ],
  });
  registry.register({
    name: "Audit",
    routes: [{ id: "audit.list", path: "/audit", component: AuditPage, permission: "Audit.AuditLogs.Read" }],
    menu: [
      {
        id: "audit.menu",
        label: "sample.audit.menu",
        route: "audit.list",
        order: 20,
        permission: "Audit.AuditLogs.Read",
      },
    ],
  });
  for (const module of platformModules()) {
    registry.register(module);
  }
  return registry;
}

/** The sample's own English texts; the backend does not know these keys (`sample.*`), so they are the fallback of the translator. */
export const sampleMessages: Readonly<Record<string, string>> = {
  "sample.widgets.menu": "Widgets",
  "sample.widgets.title": "Widgets",
  "sample.widgets.new": "New widget",
  "sample.widgets.name": "Name",
  "sample.widgets.created": "Created",
  "sample.widgets.create": "Create",
  "sample.audit.menu": "Audit log",
  "sample.audit.title": "Audit log",
  "sample.audit.when": "When",
  "sample.audit.kind": "Kind",
  "sample.audit.operation": "Operation",
  "sample.audit.outcome": "Outcome",
};

export const sampleMessagesCs: Readonly<Record<string, string>> = {
  "sample.widgets.menu": "Widgety",
  "sample.widgets.title": "Widgety",
  "sample.widgets.new": "Nový widget",
  "sample.widgets.name": "Název",
  "sample.widgets.created": "Vytvořeno",
  "sample.widgets.create": "Vytvořit",
  "sample.audit.menu": "Auditní záznam",
  "sample.audit.title": "Auditní záznam",
  "sample.audit.when": "Kdy",
  "sample.audit.kind": "Druh",
  "sample.audit.operation": "Operace",
  "sample.audit.outcome": "Výsledek",
  "shell.loading": "Načítám…",
  "shell.signOut": "Odhlásit",
  "shell.signedInAs": "Přihlášen jako {name}",
  "shell.menu": "Hlavní nabídka",
  "shell.notFound.title": "Stránka nenalezena",
  "shell.notFound.detail": "Na adrese {path} nic není.",
  "shell.forbidden.title": "Bez přístupu",
  "shell.forbidden.detail": "Váš účet nemůže tuto stránku otevřít.",
  "shell.error.title": "Něco se pokazilo",
  "shell.error.reference": "Odkaz: {traceId}",
  "shell.error.retry": "Zkusit znovu",
};
