import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { SortableProperties } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  useAsk,
  useCreateRequest,
  useDate,
  useGridQuery,
  useSelectedRecord,
  useT,
  useUnsavedChanges,
} from "@eolent/shell";
import { useChange, useList, useResource } from "@eolent/shell/data";
import { Fields, FormActions, StaleNotice, patchBody, useValidation, valuesOf } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Choice,
  DataGrid,
  Dialog,
  EmptyState,
  Fieldset,
  LoadMore,
  Page,
  Section,
  Spinner,
  Stack,
  Tabs,
  Text,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import type { PermissionItem, RoleResponse } from "./types.ts";

type RolesPath = "/api/v1/roles";
// What the list declares (x-eolent-sortable): the roles can be sorted by when they were created, and none of their properties is filterable.
const sortable: readonly SortableProperties[RolesPath][] = ["createdAt"];

function useRoleSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    { name: "name", label: t("identity.field.name"), help: t("identity.help.roleName"), required: true },
    {
      name: "description",
      label: t("identity.field.description"),
      help: t("identity.help.roleDescription"),
      type: "textarea",
    },
  ];
}

/** The notice of a refused change (`412`) with the texts of this module. */
function Stale(props: { readonly stale: boolean; readonly onReload: () => void }): ReactNode {
  const t = useT();
  return (
    <StaleNotice
      stale={props.stale}
      onReload={props.onReload}
      title={t("identity.stale.title")}
      detail={t("identity.stale.detail")}
      reloadLabel={t("identity.stale.reload")}
    />
  );
}

/** The roles of the tenant: the list, the form of a new one, and the detail of the selected one (`/roles/<id>`) with the grid of its permissions. */
export function RolesPage(): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  const grid = useGridQuery<SortableProperties[RolesPath], never>({ sortable, filterable: [] });
  const [selected, setSelected] = useSelectedRecord("/roles");
  const [creating, setCreating] = useState(false);
  // While the new role is on its way the dialog cannot be closed: closing it would drop the form's idempotency key.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/roles", {
        query: { limit: 50, ...(cursor === undefined ? {} : { cursor }) },
        sort: grid.apiSort,
        signal,
      }),
    [client, grid.key],
  );
  // The columns are built once per language, so they call the latest setter (it follows the address) through a ref.
  const select = useRef(setSelected);
  select.current = setSelected;
  const columns = useMemo<readonly GridColumn<RoleResponse>[]>(
    () => [
      {
        id: "name",
        header: t("identity.field.name"),
        hideable: false,
        cell: (role) => (
          <>
            <RecordLink
              base="/roles"
              id={role.id}
              variant="ghost"
              size="sm"
              onSelect={() => {
                select.current(role.id);
              }}
            >
              {role.name}
            </RecordLink>{" "}
            {role.isAdministrator ? <Badge>{t("identity.role.administrator")}</Badge> : null}
          </>
        ),
      },
      { id: "description", header: t("identity.field.description"), cell: (role) => role.description ?? "" },
      {
        id: "permissions",
        header: t("identity.field.permissions"),
        cell: (role) => role.permissions.length,
      },
      {
        id: "createdAt",
        header: t("identity.field.createdAt"),
        sortable: true,
        cell: (role) => date(role.createdAt),
      },
    ],
    [t, date],
  );
  const labels = useMemo(
    () => ({
      filterBy: (header: string) => t("identity.grid.filterBy", { header }),
      from: (header: string) => t("identity.grid.from", { header }),
      to: (header: string) => t("identity.grid.to", { header }),
      any: t("identity.status.any"),
      columns: t("identity.grid.columns"),
      loading: t("shell.loading"),
    }),
    [t],
  );
  return (
    <Page
      title={t("identity.roles.title")}
      actions={
        <Allowed permission="Identity.Roles.Create">
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("identity.roles.new")}
          </Button>
        </Allowed>
      }
      detail={
        <>
          {selected === undefined ? null : (
            <RoleDetail
              key={selected}
              id={selected}
              onChanged={list.reload}
              onClose={() => {
                setSelected(undefined);
                // A grant or a removal changed the permission count shown in the list: it is read again when the detail closes, not after every tick (which would empty the list and drop its pages).
                list.reload();
              }}
            />
          )}
          <Dialog
            open={creating}
            dismissible={!busy}
            title={t("identity.roles.new")}
            onClose={() => {
              setCreating(false);
            }}
          >
            <NewRole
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
        </>
      }
    >
      {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      <DataGrid
        columns={columns}
        rows={list.items}
        getRowId={(role) => role.id}
        labels={labels}
        sort={grid.sort}
        onSortChange={grid.onSortChange}
        selectedId={selected}
        loading={list.loading}
        empty={list.problem === undefined ? <EmptyState>{t("identity.roles.none")}</EmptyState> : undefined}
      />
      <LoadMore
        hasMore={list.hasMore}
        loading={list.loading}
        onMore={list.more}
        label={t("identity.more")}
        loadingLabel={t("shell.loading")}
      />
    </Page>
  );
}

function NewRole(props: {
  readonly onPending: (pending: boolean) => void;
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useRoleSpecs();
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
        const description = (values.description ?? "").trim();
        void change
          .run(
            (key) =>
              client.post("/api/v1/roles", {
                body: {
                  name: (values.name ?? "").trim(),
                  description: description === "" ? null : description,
                },
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((role) => {
            if (role !== undefined) {
              props.onCreated(role.id);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="new-role"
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
            {t("identity.cancel")}
          </Button>
          <Button type="submit" disabled={change.pending}>
            {t("identity.create")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

function RoleDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [tab, setTab] = useState("details");
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/roles/{roleId}", { path: { roleId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const role = result.value;
  const done = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <Section
      title={
        <>
          {role.name} {role.isAdministrator ? <Badge>{t("identity.role.administrator")}</Badge> : null}
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("identity.close")}
        </Button>
      }
    >
      {role.isAdministrator ? (
        <Text size="base" tone="muted">
          {t("identity.role.admin.note")}
        </Text>
      ) : null}
      <Tabs
        label={t("identity.roles.sections")}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: "details", label: t("identity.tab.details") },
          { id: "permissions", label: t("identity.tab.permissions") },
          ...(role.isAdministrator ? [] : [{ id: "actions", label: t("identity.tab.actions") }]),
        ]}
      >
        {tab === "details" ? <RoleForm role={role} onSaved={done} onReload={reload} /> : null}
        {tab === "permissions" ? <PermissionGrid role={role} onChanged={reload} /> : null}
        {tab === "actions" && !role.isAdministrator ? (
          <RoleActions
            role={role}
            onDeleted={() => {
              props.onChanged();
              props.onClose();
            }}
          />
        ) : null}
      </Tabs>
    </Section>
  );
}

function RoleForm(props: {
  readonly role: RoleResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useRoleSpecs();
  const change = useChange();
  const validation = useValidation(specs);
  const names = ["name", "description"] as const;
  const original = valuesOf(props.role, names);
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const allowed = usePermission("Identity.Roles.Update") && !props.role.isAdministrator;
  const body = patchBody(values, original, names);
  const unchanged = Object.keys(body).length === 0;
  useUnsavedChanges(!unchanged);
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!allowed || !validation.check(values, Object.keys(body))) {
          return;
        }
        void change
          .run(() =>
            client.patch("/api/v1/roles/{roleId}", {
              path: { roleId: props.role.id },
              body,
              headers: { "If-Match": ifMatch(props.role) },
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
      <Stack>
        <Fields
          prefix="role"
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
          <Stack direction="horizontal" justify="end">
            <Button type="submit" disabled={change.pending || unchanged}>
              {t("identity.save")}
            </Button>
          </Stack>
        ) : null}
      </Stack>
    </form>
  );
}

/** The catalogue as the grid shows it: by module, the groups (permissions with no parent) and, under each, everything that descends from it with its depth. */
interface Group {
  readonly module: string;
  readonly head: PermissionItem;
  readonly members: readonly { readonly item: PermissionItem; readonly depth: number }[];
}

function groupsOf(items: readonly PermissionItem[]): readonly Group[] {
  const names = new Set(items.map((item) => item.name));
  const heads = items.filter((item) => item.parent === null || !names.has(item.parent));
  const below = (parent: string, depth: number, seen: ReadonlySet<string>): Group["members"] =>
    items
      .filter((item) => item.parent === parent && !seen.has(item.name))
      .flatMap((item) => [{ item, depth }, ...below(item.name, depth + 1, new Set([...seen, item.name]))]);
  return heads
    .map((head) => ({ module: head.module, head, members: below(head.name, 1, new Set([head.name])) }))
    .sort((a, b) => a.module.localeCompare(b.module) || a.head.name.localeCompare(b.head.name));
}

/**
 * The permissions of a role as the catalogue: a tick is a grant and an untick a removal, each one call, applied at once on the screen and put back when the backend refuses. The tenant administrator role shows every
 * permission ticked and cannot be changed. A person who may not grant sees the ticks and cannot change them.
 */
function PermissionGrid(props: { readonly role: RoleResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const mayGrant = usePermission("Identity.Roles.Grant");
  // A tick whose call is out: a second event for any box sends nothing and changes nothing (the boxes are disabled only after the next render).
  const inFlight = useRef(false);
  // The ticks the person has made and the backend has not yet confirmed by a new version of the role.
  const [shown, setShown] = useState<Readonly<Record<string, boolean>>>({});
  const version = props.role.version;
  useEffect(() => {
    setShown({});
  }, [version]);
  const catalogue = useResource((signal) => client.get("/api/v1/permissions", { signal }), [client]);
  if (catalogue.result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (catalogue.result.state === "failed") {
    return <ProblemAlert problem={catalogue.result.problem} onRetry={catalogue.reload} />;
  }
  const items = catalogue.result.value.items;
  const groups = groupsOf(items);
  const held = new Set(props.role.permissions);
  const isHeld = (name: string): boolean => props.role.isAdministrator || (shown[name] ?? held.has(name));
  const locked = !mayGrant || props.role.isAdministrator || change.pending;
  const toggle = (name: string, grant: boolean): void => {
    // A second event for a box while a call is out sends nothing, and must not look like a refusal of the first.
    if (locked || inFlight.current) {
      return;
    }
    inFlight.current = true;
    setShown((previous) => ({ ...previous, [name]: grant }));
    void change
      .run(async () => {
        if (grant) {
          await client.post("/api/v1/roles/{roleId}/grants", {
            path: { roleId: props.role.id },
            body: { permissions: [name] },
          });
        } else {
          await client.delete("/api/v1/roles/{roleId}/grants/{permission}", {
            path: { roleId: props.role.id, permission: name },
          });
        }
        // A removal answers 204 with no body: the value that says it went through is this one, not what the client returned.
        return true;
      })
      .then((done) => {
        inFlight.current = false;
        if (done === undefined) {
          // Refused: the tick goes back to what the role holds.
          setShown((previous) =>
            Object.fromEntries(Object.entries(previous).filter(([key]) => key !== name)),
          );
        } else {
          props.onChanged();
        }
      });
  };
  return (
    <Stack>
      <Text size="base" tone="muted">
        {t(props.role.isAdministrator ? "identity.permissions.admin" : "identity.permissions.help")}
      </Text>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      {groups.length === 0 ? <EmptyState>{t("identity.permissions.none")}</EmptyState> : null}
      {groups.map((group) => (
        <Fieldset key={group.head.name} legend={group.module}>
          {[{ item: group.head, depth: 0 }, ...group.members].map(({ item, depth }) => (
            <Choice
              key={item.name}
              label={
                depth === 0 ? (
                  <Text as="span" weight="medium">
                    {item.name}
                  </Text>
                ) : (
                  item.name
                )
              }
              level={depth}
              checked={isHeld(item.name)}
              disabled={locked}
              onChange={(event) => {
                toggle(item.name, event.target.checked);
              }}
            />
          ))}
        </Fieldset>
      ))}
    </Stack>
  );
}

function RoleActions(props: { readonly role: RoleResponse; readonly onDeleted: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  return (
    <Allowed permission="Identity.Roles.Delete">
      {asking}
      <Stack gap="md">
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        <Stack
          direction={{ base: "vertical", sm: "horizontal" }}
          gap={{ base: "sm", sm: "xl" }}
          align={{ sm: "center" }}
          justify={{ sm: "between" }}
        >
          <Text size="base" tone="muted">
            {t("identity.action.deleteRole.help")}
          </Text>
          <Button
            variant="destructive"
            disabled={change.pending}
            onClick={() => {
              ask(
                {
                  title: t("identity.deleteRole.title", { name: props.role.name }),
                  detail: t("identity.deleteRole.detail"),
                  confirmLabel: t("identity.action.deleteRole"),
                  cancelLabel: t("identity.cancel"),
                },
                () => {
                  void change
                    .run(async () => {
                      await client.delete("/api/v1/roles/{roleId}", { path: { roleId: props.role.id } });
                      // The answer is 204 with no body: this value says that it went through.
                      return true;
                    })
                    .then((done) => {
                      if (done !== undefined) {
                        props.onDeleted();
                      }
                    });
                },
              );
            }}
          >
            {t("identity.action.deleteRole")}
          </Button>
        </Stack>
      </Stack>
    </Allowed>
  );
}
