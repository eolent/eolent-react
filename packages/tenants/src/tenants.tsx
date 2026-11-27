import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  useAsk,
  useCreateRequest,
  useDate,
  useSearchState,
  useSelectedRecord,
  useT,
  useToast,
  useUnsavedChanges,
} from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import { Fields, FormActions, StaleNotice, patchBody, useValidation, valuesOf } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  EmptyState,
  Input,
  LoadMore,
  Select,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
} from "@eolent/ui";
import { useClient } from "./client.tsx";
import { asCreateBody } from "./types.ts";
import type { TenantResponse } from "./types.ts";

const statuses = ["active", "suspended"] as const;

function useNewSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    { name: "slug", label: t("tenants.field.slug"), help: t("tenants.help.slug"), required: true },
    { name: "name", label: t("tenants.field.name"), help: t("tenants.help.name"), required: true },
    {
      name: "administrator",
      label: t("tenants.field.administrator"),
      help: t("tenants.help.administrator"),
      type: "email",
    },
  ];
}

function useRenameSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    { name: "slug", label: t("tenants.field.slug"), help: t("tenants.help.slug"), required: true },
    { name: "name", label: t("tenants.field.name"), help: t("tenants.help.name"), required: true },
  ];
}

/** The notice of a refused change (`412`) with the texts of this module. */
function Stale(props: { readonly stale: boolean; readonly onReload: () => void }): ReactNode {
  const t = useT();
  return (
    <StaleNotice
      stale={props.stale}
      onReload={props.onReload}
      title={t("tenants.stale.title")}
      detail={t("tenants.stale.detail")}
      reloadLabel={t("tenants.stale.reload")}
    />
  );
}

/** A badge for the state of a tenant. */
function StatusBadge(props: { readonly status: string }): ReactNode {
  const t = useT();
  return (
    <Badge variant={props.status === "active" ? "default" : "secondary"}>
      {(statuses as readonly string[]).includes(props.status)
        ? t(`tenants.status.${props.status}`)
        : props.status}
    </Badge>
  );
}

/** The tenant id with a button that copies it: the identity provider must put it into the tokens of the tenant's people, so the person who creates a tenant needs it at hand. */
function TenantId(props: { readonly id: string }): ReactNode {
  const t = useT();
  const toasts = useToast();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">{t("tenants.field.id")}</span>
        <code className="rounded bg-muted px-2 py-1 text-sm">{props.id}</code>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            // Copying can be refused (no secure context, no permission): the id stays on the screen to select by hand.
            // No Clipboard API outside a secure context (plain http on a LAN address): the click does nothing and the id stays on the screen.
            if (typeof navigator.clipboard === "undefined") {
              return;
            }
            navigator.clipboard
              .writeText(props.id)
              .then(() => {
                toasts.notify(t("tenants.id.copied"), "success");
              })
              .catch(() => undefined);
          }}
        >
          {t("tenants.id.copy")}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t("tenants.id.help")}</p>
    </div>
  );
}

/** The tenants of the installation (the screen of a host operator): a searchable list with a state filter, the form of a new tenant, and the detail of the selected one (`/tenants/<id>`). */
export function TenantsPage(): ReactNode {
  const t = useT();
  const client = useClient();
  // The filters are in the address, so a filtered list can be linked and reloaded.
  const [{ q, status }, setFilters] = useSearchState({ q: "", status: "" });
  const filtered = q.trim() !== "" || status !== "";
  const [selected, setSelected] = useSelectedRecord("/tenants");
  const [creating, setCreating] = useState(false);
  // While the new tenant is on its way the dialog cannot be closed: closing it would drop the form's idempotency key.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/tenants", {
        query: {
          limit: 25,
          ...(cursor === undefined ? {} : { cursor }),
          ...(q.trim() === "" ? {} : { q: q.trim() }),
        },
        ...(status === "" ? {} : { filter: { status } }),
        signal,
      }),
    [client, q, status],
  );
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("tenants.title")}</CardTitle>
          <Allowed permission="Tenants.Tenants.Create">
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("tenants.new")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              aria-label={t("tenants.search")}
              placeholder={t("tenants.search")}
              className="max-w-xs"
              value={q}
              onChange={(event) => {
                setFilters({ q: event.target.value });
              }}
            />
            <Select
              aria-label={t("tenants.filter.status")}
              className="max-w-48"
              value={status}
              onChange={(event) => {
                setFilters({ status: event.target.value });
              }}
            >
              <option value="">{t("tenants.status.any")}</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {t(`tenants.status.${value}`)}
                </option>
              ))}
            </Select>
            {filtered ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setFilters({ q: "", status: "" });
                }}
              >
                {t("tenants.filter.clear")}
              </Button>
            ) : null}
          </div>
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("tenants.field.name")}</TableHead>
                <TableHead>{t("tenants.field.slug")}</TableHead>
                <TableHead>{t("tenants.field.status")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((tenant) => (
                <TableRow key={tenant.id} aria-selected={tenant.id === selected}>
                  <TableCell>
                    <RecordLink
                      base="/tenants"
                      id={tenant.id}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                      onSelect={() => {
                        setSelected(tenant.id);
                      }}
                    >
                      {tenant.name}
                    </RecordLink>
                  </TableCell>
                  <TableCell>{tenant.slug}</TableCell>
                  <TableCell>
                    <StatusBadge status={tenant.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState>{t(filtered ? "tenants.empty" : "tenants.none")}</EmptyState>
          ) : null}
          <LoadMore
            hasMore={list.hasMore}
            loading={list.loading}
            onMore={list.more}
            label={t("tenants.more")}
            loadingLabel={t("shell.loading")}
          />
        </CardContent>
      </Card>
      {selected === undefined ? null : (
        <TenantDetail
          key={selected}
          id={selected}
          onChanged={list.reload}
          onClose={() => {
            setSelected(undefined);
          }}
        />
      )}
      <Dialog
        open={creating}
        dismissible={!busy}
        title={t("tenants.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewTenant
          onPending={setBusy}
          onCreated={(id) => {
            setCreating(false);
            setSelected(id);
            list.reload();
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      </Dialog>
    </div>
  );
}

function NewTenant(props: {
  readonly onPending: (pending: boolean) => void;
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useNewSpecs();
  const change = useChange();
  const validation = useValidation(specs);
  const [values, setValues] = useState<Values>({});
  const { onPending } = props;
  useEffect(() => {
    onPending(change.pending);
    return () => {
      onPending(false);
    };
  }, [change.pending, onPending]);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!validation.check(values)) {
          return;
        }
        const administrator = (values.administrator ?? "").trim();
        void change
          .run(
            (key) =>
              client.post("/api/v1/tenants", {
                body: asCreateBody({
                  slug: (values.slug ?? "").trim(),
                  name: (values.name ?? "").trim(),
                  administrator: administrator === "" ? null : administrator,
                }),
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((tenant) => {
            if (tenant !== undefined) {
              props.onCreated(tenant.id);
            }
          });
      }}
    >
      <Fields
        prefix="new-tenant"
        specs={specs}
        values={values}
        errors={{ ...validation.errors, ...change.fields }}
        disabled={change.pending}
        onChange={(name, value) => {
          const next = { ...values, [name]: value };
          setValues(next);
          validation.edit(name, next);
        }}
      />
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <FormActions>
        <Button variant="outline" disabled={change.pending} onClick={props.onCancel}>
          {t("tenants.cancel")}
        </Button>
        <Button type="submit" disabled={change.pending}>
          {t("tenants.create")}
        </Button>
      </FormActions>
    </form>
  );
}

function TenantDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [tab, setTab] = useState("details");
  const mayInvite = usePermission("Identity.TenantAdministrators.Invite");
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/tenants/{tenantId}", { path: { tenantId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const tenant = result.value;
  const done = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">
          {tenant.name} <StatusBadge status={tenant.status} />
        </CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("tenants.close")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <TenantId id={tenant.id} />
        <Tabs
          label={t("tenants.sections")}
          value={tab}
          onValueChange={setTab}
          tabs={[
            { id: "details", label: t("tenants.tab.details") },
            ...(mayInvite ? [{ id: "administrators", label: t("tenants.tab.administrators") }] : []),
            { id: "actions", label: t("tenants.tab.actions") },
          ]}
        >
          {tab === "details" ? <TenantForm tenant={tenant} onSaved={done} onReload={reload} /> : null}
          {tab === "administrators" && mayInvite ? <Administrators tenant={tenant} /> : null}
          {tab === "actions" ? <TenantActions tenant={tenant} onChanged={done} /> : null}
        </Tabs>
      </CardContent>
    </Card>
  );
}

function TenantForm(props: {
  readonly tenant: TenantResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  const specs = useRenameSpecs();
  const change = useChange();
  const validation = useValidation(specs);
  const names = ["slug", "name"] as const;
  const original = valuesOf(props.tenant, names);
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const allowed = usePermission("Tenants.Tenants.Update");
  const body = patchBody(values, original, names);
  const unchanged = Object.keys(body).length === 0;
  useUnsavedChanges(!unchanged);
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!allowed || !validation.check(values, Object.keys(body))) {
          return;
        }
        void change
          .run(() =>
            client.patch("/api/v1/tenants/{tenantId}", {
              path: { tenantId: props.tenant.id },
              body,
              headers: { "If-Match": ifMatch(props.tenant) },
            }),
          )
          .then((saved) => {
            if (saved !== undefined) {
              setEdits({});
              props.onSaved();
            }
          });
      }}
    >
      <p className="text-sm text-muted-foreground">
        {t("tenants.field.createdAt")}: {date(props.tenant.createdAt)}
        {props.tenant.suspendedAt === null
          ? ""
          : ` · ${t("tenants.field.suspendedAt")}: ${date(props.tenant.suspendedAt)}`}
      </p>
      <Fields
        prefix="tenant"
        specs={specs}
        values={values}
        errors={{ ...validation.errors, ...change.fields }}
        disabled={change.pending || !allowed}
        onChange={(name, value) => {
          setEdits((previous) => ({ ...previous, [name]: value }));
          validation.edit(name, { ...values, [name]: value });
        }}
      />
      <Stale
        stale={change.stale}
        onReload={() => {
          change.clear();
          props.onReload();
        }}
      />
      {change.problem === undefined || change.stale ? null : <ProblemAlert problem={change.problem} />}
      {allowed ? (
        <div className="flex justify-end">
          <Button type="submit" disabled={change.pending || unchanged}>
            {t("tenants.save")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function Administrators(props: { readonly tenant: TenantResponse }): ReactNode {
  const t = useT();
  const client = useClient();
  const specs: readonly FieldSpec[] = [
    { name: "email", label: t("tenants.field.adminEmail"), type: "email", required: true },
  ];
  const change = useChange();
  const validation = useValidation(specs);
  const [values, setValues] = useState<Values>({});
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!validation.check(values)) {
          return;
        }
        void change
          .run(
            async () => {
              await client.post("/api/v1/tenants/{tenantId}/administrators", {
                path: { tenantId: props.tenant.id },
                body: { email: (values.email ?? "").trim() },
              });
              // The answer is 204 with no body: this value says that it went through.
              return true;
            },
            { success: t("tenants.admins.invited") },
          )
          .then((done) => {
            if (done !== undefined) {
              setValues({});
            }
          });
      }}
    >
      <p className="text-sm text-muted-foreground">{t("tenants.admins.help")}</p>
      <Fields
        prefix="tenant-admin"
        specs={specs}
        values={values}
        errors={{ ...validation.errors, ...change.fields }}
        disabled={change.pending}
        onChange={(name, value) => {
          const next = { ...values, [name]: value };
          setValues(next);
          validation.edit(name, next);
        }}
      />
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <div className="flex justify-end">
        <Button type="submit" disabled={change.pending}>
          {t("tenants.admins.invite")}
        </Button>
      </div>
    </form>
  );
}

function TenantActions(props: {
  readonly tenant: TenantResponse;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const suspended = props.tenant.status === "suspended";
  const run = (): void => {
    void change
      .run(() =>
        client.post(
          suspended
            ? "/api/v1/tenants/{tenantId}/actions/reactivate"
            : "/api/v1/tenants/{tenantId}/actions/suspend",
          { path: { tenantId: props.tenant.id } },
        ),
      )
      .then((done) => {
        if (done !== undefined) {
          props.onChanged();
        }
      });
  };
  return (
    <Allowed permission="Tenants.Tenants.Suspend">
      {asking}
      <div className="flex flex-col gap-3">
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <p className="text-sm text-muted-foreground">
            {t(suspended ? "tenants.action.reactivate.help" : "tenants.action.suspend.help")}
          </p>
          <Button
            variant={suspended ? "outline" : "destructive"}
            disabled={change.pending}
            onClick={() => {
              if (suspended) {
                run();
              } else {
                ask(
                  {
                    title: t("tenants.suspend.title", { name: props.tenant.name }),
                    detail: t("tenants.suspend.detail"),
                    confirmLabel: t("tenants.action.suspend"),
                    cancelLabel: t("tenants.cancel"),
                  },
                  run,
                );
              }
            }}
          >
            {t(suspended ? "tenants.action.reactivate" : "tenants.action.suspend")}
          </Button>
        </div>
      </div>
    </Allowed>
  );
}
