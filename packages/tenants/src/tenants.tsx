import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import { Allowed } from "@eolent/core/react";
import {
  ListPage,
  ProblemAlert,
  RecordLink,
  RecordSection,
  pageParameters,
  useCreateRequest,
  useDate,
  useT,
} from "@eolent/shell";
import { useChange } from "@eolent/shell/data";
import { Fields, FormActions, useValidation } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, Dialog, Stack, Text } from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import { asCreateBody } from "./types.ts";
import type { TenantResponse } from "./types.ts";

const statuses = ["active", "suspended"] as const;

type TenantsPath = "/api/v1/tenants";
// What the list declares (x-eolent-sortable and x-eolent-filterable); the search `q` is the list's own parameter and stays in the toolbar.
const sortable: readonly SortableProperties[TenantsPath][] = ["createdAt"];
const filterable: readonly FilterableProperties[TenantsPath][] = ["status"];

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

/** The fields of the open tenant: its id (to copy into the identity provider), slug and name (edited), state, and when it was created and suspended. */
function useDetailSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    ...useRenameSpecs(),
    {
      name: "status",
      label: t("tenants.field.status"),
      display: "badge",
      readOnly: true,
      options: statuses.map((status) => ({ value: status, label: t(`tenants.status.${status}`) })),
      tones: { active: "default", suspended: "secondary" },
    },
    { name: "createdAt", label: t("tenants.field.createdAt"), display: "datetime", readOnly: true },
    { name: "suspendedAt", label: t("tenants.field.suspendedAt"), display: "datetime", readOnly: true },
    // The identity provider must put this id into the tokens of the tenant's people, so it is shown with a copy button and the reason.
    {
      name: "id",
      label: t("tenants.field.id"),
      help: t("tenants.id.help"),
      display: "code",
      readOnly: true,
      wide: true,
    },
  ];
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

/** The tenants of the installation (the screen of a host operator): a searchable list with a state filter, the form of a new tenant, and the detail of the selected one (`/tenants/<id>`). */
export function TenantsPage(): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  const [creating, setCreating] = useState(false);
  // While the new tenant is on its way the dialog cannot be closed: closing it would drop the form's idempotency key.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<TenantResponse>[] => [
      {
        id: "name",
        header: t("tenants.field.name"),
        hideable: false,
        cell: (tenant) => (
          <RecordLink
            base="/tenants"
            id={tenant.id}
            variant="ghost"
            size="sm"
            onSelect={() => {
              open(tenant.id);
            }}
          >
            {tenant.name}
          </RecordLink>
        ),
      },
      { id: "slug", header: t("tenants.field.slug"), cell: (tenant) => tenant.slug },
      {
        id: "status",
        header: t("tenants.field.status"),
        filter: {
          kind: "select",
          options: statuses.map((value) => ({ value, label: t(`tenants.status.${value}`) })),
        },
        cell: (tenant) => <StatusBadge status={tenant.status} />,
        value: (tenant) =>
          (statuses as readonly string[]).includes(tenant.status)
            ? t(`tenants.status.${tenant.status}`)
            : tenant.status,
      },
      {
        id: "createdAt",
        header: t("tenants.field.createdAt"),
        sortable: true,
        cell: (tenant) => date(tenant.createdAt),
      },
    ],
    [t, date],
  );
  const gridLabels = useMemo(() => ({ any: t("tenants.status.any") }), [t]);
  // The search is in the address (`?q=acme`); the sort and the column filters are too (`?sort=-createdAt&filter[status]=suspended`), so a filtered list can be linked and reloaded.
  return (
    <ListPage<TenantResponse, SortableProperties[TenantsPath], FilterableProperties[TenantsPath]>
      title={t("tenants.title")}
      sortable={sortable}
      filterable={filterable}
      searchable
      searchLabel={t("tenants.search")}
      base="/tenants"
      deps={[client]}
      load={(query, signal) => {
        const status = query.filter.status;
        return client.get("/api/v1/tenants", {
          query: {
            ...pageParameters(query, 25),
            ...(query.q === undefined ? {} : { q: query.q }),
          },
          sort: query.sort,
          ...(status === undefined || status === "" ? {} : { filter: { status } }),
          signal,
        });
      }}
      columns={columns}
      getRowId={(tenant) => tenant.id}
      gridLabels={gridLabels}
      empty={{ none: t("tenants.none"), noMatch: t("tenants.empty") }}
      actions={
        <Allowed permission="Tenants.Tenants.Create">
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("tenants.new")}
          </Button>
        </Allowed>
      }
      detail={(id, close, page) => <TenantDetail id={id} onChanged={page.reload} onClose={close} />}
      dialogs={(page) => (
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
              page.setSelected(id);
              page.reload();
            }}
            onCancel={() => {
              setCreating(false);
            }}
          />
        </Dialog>
      )}
    />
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
      <Stack>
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
      </Stack>
    </form>
  );
}

/** The open tenant (`/tenants/<id>`): a `RecordSection` with its state beside the name, _Suspend_ or _Reactivate_, _Edit_ (slug and name) and the invitation of administrators as a related part. */
function TenantDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const fields = useDetailSpecs();
  const transition = (action: "suspend" | "reactivate") => (tenant: TenantResponse) =>
    client.post(
      action === "suspend"
        ? "/api/v1/tenants/{tenantId}/actions/suspend"
        : "/api/v1/tenants/{tenantId}/actions/reactivate",
      { path: { tenantId: tenant.id } },
    );
  return (
    <RecordSection<TenantResponse>
      load={(signal) => client.get("/api/v1/tenants/{tenantId}", { path: { tenantId: props.id }, signal })}
      title={(tenant) => tenant.name}
      fields={fields}
      stateField="status"
      actions={[
        {
          id: "suspend",
          label: t("tenants.action.suspend"),
          permission: "Tenants.Tenants.Suspend",
          shown: (tenant) => tenant.status !== "suspended",
          ask: (tenant) => ({
            title: t("tenants.suspend.title", { name: tenant.name }),
            detail: t("tenants.suspend.detail"),
            confirmLabel: t("tenants.action.suspend"),
          }),
          success: t("tenants.suspended"),
          run: transition("suspend"),
        },
        {
          id: "reactivate",
          label: t("tenants.action.reactivate"),
          permission: "Tenants.Tenants.Suspend",
          shown: (tenant) => tenant.status === "suspended",
          success: t("tenants.reactivated"),
          run: transition("reactivate"),
        },
      ]}
      update={{
        permission: "Tenants.Tenants.Update",
        save: (tenant, changes) =>
          client.patch("/api/v1/tenants/{tenantId}", {
            path: { tenantId: tenant.id },
            body: changes,
            headers: { "If-Match": ifMatch(tenant) },
          }),
      }}
      related={[
        {
          id: "administrators",
          title: t("tenants.tab.administrators"),
          permission: "Identity.TenantAdministrators.Invite",
          render: (tenant) => <Administrators tenant={tenant} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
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
      <Stack>
        <Text size="base" tone="muted">
          {t("tenants.admins.help")}
        </Text>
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
        <Stack direction="horizontal" justify="end">
          <Button type="submit" disabled={change.pending}>
            {t("tenants.admins.invite")}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
