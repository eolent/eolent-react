import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  useAsk,
  useCreateRequest,
  useDate,
  useGridQuery,
  useSearchState,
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
  Input,
  LoadMore,
  Page,
  Section,
  Spinner,
  Stack,
  Tabs,
  Text,
  Toolbar,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import { asInviteBody } from "./types.ts";
import type { UserResponse } from "./types.ts";

const statuses = ["invited", "active", "disabled"] as const;

type UsersPath = "/api/v1/users";
type UserRow = UserResponse;
// What the list declares (x-eolent-sortable and x-eolent-filterable); the search `q` is the list's own parameter and stays in the toolbar.
const sortable: readonly SortableProperties[UsersPath][] = ["createdAt"];
const filterable: readonly FilterableProperties[UsersPath][] = ["status"];

function useInviteSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    {
      name: "email",
      label: t("identity.field.email"),
      help: t("identity.help.email"),
      type: "email",
      required: true,
      maxLength: 320,
    },
    {
      name: "displayName",
      label: t("identity.field.displayName"),
      help: t("identity.help.displayName"),
      maxLength: 200,
    },
  ];
}

function useRenameSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    {
      name: "displayName",
      label: t("identity.field.displayName"),
      help: t("identity.help.displayName"),
      maxLength: 200,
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

/** A badge for the state of a user. */
function StatusBadge(props: { readonly status: string }): ReactNode {
  const t = useT();
  return (
    <Badge variant={props.status === "active" ? "default" : "secondary"}>
      {(statuses as readonly string[]).includes(props.status)
        ? t(`identity.status.${props.status}`)
        : props.status}
    </Badge>
  );
}

/** The users of the tenant: a searchable list with a state filter, the form that invites one, and the detail of the selected one (`/users/<id>`). */
export function UsersPage(): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  // The search is in the address (`?q=jana`); the sort and the column filters are too (`?sort=-createdAt&filter[status]=disabled`), so a filtered list can be linked and reloaded.
  const [{ q }, setSearch] = useSearchState({ q: "" });
  const grid = useGridQuery<SortableProperties[UsersPath], FilterableProperties[UsersPath]>({
    sortable,
    filterable,
  });
  const filtered = q.trim() !== "" || grid.filtered;
  const [selected, setSelected] = useSelectedRecord("/users");
  const [inviting, setInviting] = useState(false);
  // While the invitation is on its way the dialog cannot be closed: closing it would drop the form's idempotency key, and a second try would be a second invitation.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setInviting(true);
  });
  const status = grid.apiFilter.status;
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/users", {
        query: {
          limit: 25,
          ...(cursor === undefined ? {} : { cursor }),
          ...(q.trim() === "" ? {} : { q: q.trim() }),
        },
        sort: grid.apiSort,
        ...(status === undefined || status === "" ? {} : { filter: { status } }),
        signal,
      }),
    [client, q, grid.key],
  );
  // The columns are built once per language, so they call the latest setter (it follows the address) through a ref.
  const select = useRef(setSelected);
  select.current = setSelected;
  const columns = useMemo<readonly GridColumn<UserRow>[]>(
    () => [
      {
        id: "displayName",
        header: t("identity.field.displayName"),
        hideable: false,
        cell: (user) => (
          <RecordLink
            base="/users"
            id={user.id}
            variant="ghost"
            size="sm"
            onSelect={() => {
              select.current(user.id);
            }}
          >
            {user.displayName ?? user.email}
          </RecordLink>
        ),
      },
      { id: "email", header: t("identity.field.email"), cell: (user) => user.email },
      {
        id: "status",
        header: t("identity.field.status"),
        filter: {
          kind: "select",
          options: statuses.map((value) => ({ value, label: t(`identity.status.${value}`) })),
        },
        cell: (user) => <StatusBadge status={user.status} />,
      },
      { id: "roles", header: t("identity.field.roles"), cell: (user) => user.roleIds.length },
      { id: "lastSeenAt", header: t("identity.field.lastSeenAt"), cell: (user) => date(user.lastSeenAt) },
      {
        id: "createdAt",
        header: t("identity.field.createdAt"),
        sortable: true,
        cell: (user) => date(user.createdAt),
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
      title={t("identity.users.title")}
      actions={
        <Allowed permission="Identity.Users.Invite">
          <Button
            onClick={() => {
              setInviting(true);
            }}
          >
            {t("identity.users.invite")}
          </Button>
        </Allowed>
      }
      detail={
        <>
          {selected === undefined ? null : (
            <UserDetail
              key={selected}
              id={selected}
              onChanged={list.reload}
              onClose={() => {
                setSelected(undefined);
              }}
            />
          )}
          <Dialog
            open={inviting}
            dismissible={!busy}
            title={t("identity.users.invite")}
            onClose={() => {
              setInviting(false);
            }}
          >
            <InviteUser
              onPending={setBusy}
              onInvited={(id) => {
                setInviting(false);
                setSelected(id);
                list.reload();
              }}
              onCancel={() => {
                setInviting(false);
              }}
            />
          </Dialog>
        </>
      }
    >
      <Toolbar>
        <Input
          aria-label={t("identity.search")}
          placeholder={t("identity.search")}
          maxWidth="lg"
          value={q}
          onChange={(event) => {
            setSearch({ q: event.target.value });
          }}
        />
        {filtered ? (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch({ q: "" });
              grid.clear();
            }}
          >
            {t("identity.filter.clear")}
          </Button>
        ) : null}
      </Toolbar>
      {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
      <DataGrid
        columns={columns}
        rows={list.items}
        getRowId={(user) => user.id}
        labels={labels}
        sort={grid.sort}
        onSortChange={grid.onSortChange}
        filters={grid.filters}
        onFiltersChange={grid.onFiltersChange}
        selectedId={selected}
        loading={list.loading}
        empty={
          list.problem === undefined ? (
            <EmptyState>{t(filtered ? "identity.empty" : "identity.users.none")}</EmptyState>
          ) : undefined
        }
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

function InviteUser(props: {
  readonly onPending: (pending: boolean) => void;
  readonly onInvited: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useInviteSpecs();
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
        const name = (values.displayName ?? "").trim();
        void change
          .run(
            (key) =>
              client.post("/api/v1/users", {
                body: asInviteBody({
                  email: (values.email ?? "").trim(),
                  displayName: name === "" ? null : name,
                }),
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((user) => {
            if (user !== undefined) {
              props.onInvited(user.id);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="invite-user"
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
            {t("identity.invite")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

function UserDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [tab, setTab] = useState("details");
  const mayAssign = usePermission("Identity.Users.AssignRoles");
  const mayReadRoles = usePermission("Identity.Roles.Read");
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/users/{userId}", { path: { userId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const user = result.value;
  const done = (): void => {
    reload();
    props.onChanged();
  };
  return (
    <Section
      title={
        <>
          {user.displayName ?? user.email} <StatusBadge status={user.status} />
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("identity.close")}
        </Button>
      }
    >
      <Tabs
        label={t("identity.users.sections")}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: "details", label: t("identity.tab.details") },
          { id: "roles", label: t("identity.tab.roles") },
          { id: "actions", label: t("identity.tab.actions") },
        ]}
      >
        {tab === "details" ? <UserForm user={user} onSaved={done} onReload={reload} /> : null}
        {tab === "roles" ? (
          mayReadRoles ? (
            <UserRoles user={user} mayAssign={mayAssign} onChanged={done} />
          ) : (
            <Text size="base" tone="muted">
              {t("identity.userRoles.hidden", { count: user.roleIds.length })}
            </Text>
          )
        ) : null}
        {tab === "actions" ? <UserActions user={user} onChanged={done} /> : null}
      </Tabs>
    </Section>
  );
}

function UserForm(props: {
  readonly user: UserResponse;
  readonly onSaved: () => void;
  readonly onReload: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useRenameSpecs();
  const change = useChange();
  const validation = useValidation(specs);
  const names = ["displayName"] as const;
  const original = valuesOf(props.user, names);
  // What the user typed, field by field; every other field shows the loaded record, so a reload brings in what someone else changed.
  const [edits, setEdits] = useState<Values>({});
  const values: Values = { ...original, ...edits };
  const allowed = usePermission("Identity.Users.Update");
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
            client.patch("/api/v1/users/{userId}", {
              path: { userId: props.user.id },
              body,
              headers: { "If-Match": ifMatch(props.user) },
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
        <Text size="base" tone="muted">
          {props.user.email}
        </Text>
        <Fields
          prefix="user"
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
        <Allowed permission="Identity.Users.Update">
          <Stack direction="horizontal" justify="end">
            <Button type="submit" disabled={change.pending || unchanged}>
              {t("identity.save")}
            </Button>
          </Stack>
        </Allowed>
      </Stack>
    </form>
  );
}

/** The roles of the tenant with a tick for each one that the user holds; a tick or an untick is one call, applied at once. */
function UserRoles(props: {
  readonly user: UserResponse;
  readonly mayAssign: boolean;
  readonly onChanged: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  // The ticks the person has made, shown at once and until the user is read again (or put back when the backend refuses).
  const [shown, setShown] = useState<Readonly<Record<string, boolean>>>({});
  const held = props.user.roleIds.join(",");
  useEffect(() => {
    setShown({});
  }, [held, props.user.version]);
  const roles = useList(
    (cursor, signal) =>
      client.get("/api/v1/roles", {
        query: { limit: 100, ...(cursor === undefined ? {} : { cursor }) },
        signal,
      }),
    [client],
  );
  const assigned = new Set(props.user.roleIds);
  const toggle = (roleId: string, assign: boolean): void => {
    setShown((previous) => ({ ...previous, [roleId]: assign }));
    void change
      .run(async () => {
        if (assign) {
          await client.put("/api/v1/users/{userId}/roles/{roleId}", {
            path: { userId: props.user.id, roleId },
          });
        } else {
          await client.delete("/api/v1/users/{userId}/roles/{roleId}", {
            path: { userId: props.user.id, roleId },
          });
        }
        // A removal answers 204 with no body: the value that says it went through is this one, not what the client returned.
        return true;
      })
      .then((done) => {
        if (done === undefined) {
          // Refused: the tick goes back to what the user holds.
          setShown((previous) =>
            Object.fromEntries(Object.entries(previous).filter(([key]) => key !== roleId)),
          );
        } else {
          props.onChanged();
        }
      });
  };
  return (
    <Stack gap="md">
      <Text size="base" tone="muted">
        {t("identity.userRoles.help")}
      </Text>
      {roles.problem === undefined ? null : <ProblemAlert problem={roles.problem} onRetry={roles.reload} />}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      {roles.loading && roles.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
      {!roles.loading && roles.items.length === 0 && roles.problem === undefined ? (
        <EmptyState>{t("identity.userRoles.none")}</EmptyState>
      ) : null}
      <Stack as="ul" gap="sm">
        {roles.items.map((role) => (
          <li key={role.id}>
            <Choice
              label={role.name}
              detail={
                role.description === null || role.description === "" ? null : (
                  <Text as="span" size="base" tone="muted">
                    {role.description}
                  </Text>
                )
              }
              checked={shown[role.id] ?? assigned.has(role.id)}
              disabled={!props.mayAssign || change.pending}
              onChange={(event) => {
                toggle(role.id, event.target.checked);
              }}
            />
          </li>
        ))}
      </Stack>
      <LoadMore
        hasMore={roles.hasMore}
        loading={roles.loading}
        onMore={roles.more}
        label={t("identity.more")}
        loadingLabel={t("shell.loading")}
      />
    </Stack>
  );
}

function UserActions(props: { readonly user: UserResponse; readonly onChanged: () => void }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const [ask, asking] = useAsk();
  const disabled = props.user.status === "disabled";
  const run = (): void => {
    void change
      .run(() =>
        client.post(
          disabled ? "/api/v1/users/{userId}/actions/enable" : "/api/v1/users/{userId}/actions/disable",
          {
            path: { userId: props.user.id },
          },
        ),
      )
      .then((done) => {
        if (done !== undefined) {
          props.onChanged();
        }
      });
  };
  return (
    <Allowed permission="Identity.Users.Disable">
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
            {t(disabled ? "identity.action.enable.help" : "identity.action.disable.help")}
          </Text>
          <Button
            variant={disabled ? "outline" : "destructive"}
            disabled={change.pending}
            onClick={() => {
              if (disabled) {
                run();
              } else {
                ask(
                  {
                    title: t("identity.disable.title", { name: props.user.displayName ?? props.user.email }),
                    detail: t("identity.disable.detail"),
                    confirmLabel: t("identity.action.disable"),
                    cancelLabel: t("identity.cancel"),
                  },
                  run,
                );
              }
            }}
          >
            {t(disabled ? "identity.action.enable" : "identity.action.disable")}
          </Button>
        </Stack>
      </Stack>
    </Allowed>
  );
}
