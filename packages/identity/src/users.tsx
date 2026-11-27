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
import { asInviteBody } from "./types.ts";
import type { UserResponse } from "./types.ts";

const statuses = ["invited", "active", "disabled"] as const;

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
  // The filters are in the address (`?q=jana&status=disabled`), so a filtered list can be linked and reloaded.
  const [{ q, status }, setFilters] = useSearchState({ q: "", status: "" });
  const filtered = q.trim() !== "" || status !== "";
  const [selected, setSelected] = useSelectedRecord("/users");
  const [inviting, setInviting] = useState(false);
  // While the invitation is on its way the dialog cannot be closed: closing it would drop the form's idempotency key, and a second try would be a second invitation.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setInviting(true);
  });
  const list = useList(
    (cursor, signal) =>
      client.get("/api/v1/users", {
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
          <CardTitle as="h1">{t("identity.users.title")}</CardTitle>
          <Allowed permission="Identity.Users.Invite">
            <Button
              onClick={() => {
                setInviting(true);
              }}
            >
              {t("identity.users.invite")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end gap-3">
            <Input
              aria-label={t("identity.search")}
              placeholder={t("identity.search")}
              className="max-w-xs"
              value={q}
              onChange={(event) => {
                setFilters({ q: event.target.value });
              }}
            />
            <Select
              aria-label={t("identity.filter.status")}
              className="max-w-48"
              value={status}
              onChange={(event) => {
                setFilters({ status: event.target.value });
              }}
            >
              <option value="">{t("identity.status.any")}</option>
              {statuses.map((value) => (
                <option key={value} value={value}>
                  {t(`identity.status.${value}`)}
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
                {t("identity.filter.clear")}
              </Button>
            ) : null}
          </div>
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("identity.field.displayName")}</TableHead>
                <TableHead>{t("identity.field.email")}</TableHead>
                <TableHead>{t("identity.field.status")}</TableHead>
                <TableHead>{t("identity.field.roles")}</TableHead>
                <TableHead>{t("identity.field.lastSeenAt")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((user) => (
                <TableRow key={user.id} aria-selected={user.id === selected}>
                  <TableCell>
                    <RecordLink
                      base="/users"
                      id={user.id}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                      onSelect={() => {
                        setSelected(user.id);
                      }}
                    >
                      {user.displayName ?? user.email}
                    </RecordLink>
                  </TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>
                    <StatusBadge status={user.status} />
                  </TableCell>
                  <TableCell>{user.roleIds.length}</TableCell>
                  <TableCell>{date(user.lastSeenAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState>{t(filtered ? "identity.empty" : "identity.users.none")}</EmptyState>
          ) : null}
          <LoadMore
            hasMore={list.hasMore}
            loading={list.loading}
            onMore={list.more}
            label={t("identity.more")}
            loadingLabel={t("shell.loading")}
          />
        </CardContent>
      </Card>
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
    </div>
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
      className="flex flex-col gap-4"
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
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">
          {user.displayName ?? user.email} <StatusBadge status={user.status} />
        </CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("identity.close")}
        </Button>
      </CardHeader>
      <CardContent>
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
              <p className="text-sm text-muted-foreground">
                {t("identity.userRoles.hidden", { count: user.roleIds.length })}
              </p>
            )
          ) : null}
          {tab === "actions" ? <UserActions user={user} onChanged={done} /> : null}
        </Tabs>
      </CardContent>
    </Card>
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
      className="flex flex-col gap-4"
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
      <p className="text-sm text-muted-foreground">{props.user.email}</p>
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
        <div className="flex justify-end">
          <Button type="submit" disabled={change.pending || unchanged}>
            {t("identity.save")}
          </Button>
        </div>
      </Allowed>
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
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{t("identity.userRoles.help")}</p>
      {roles.problem === undefined ? null : <ProblemAlert problem={roles.problem} onRetry={roles.reload} />}
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      {roles.loading && roles.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
      {!roles.loading && roles.items.length === 0 && roles.problem === undefined ? (
        <EmptyState>{t("identity.userRoles.none")}</EmptyState>
      ) : null}
      <ul className="flex flex-col gap-2">
        {roles.items.map((role) => (
          <li key={role.id}>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={shown[role.id] ?? assigned.has(role.id)}
                  disabled={!props.mayAssign || change.pending}
                  onChange={(event) => {
                    toggle(role.id, event.target.checked);
                  }}
                />
                <span>{role.name}</span>
              </label>
              {role.description === null || role.description === "" ? null : (
                <span className="text-sm text-muted-foreground">{role.description}</span>
              )}
            </div>
          </li>
        ))}
      </ul>
      <LoadMore
        hasMore={roles.hasMore}
        loading={roles.loading}
        onMore={roles.more}
        label={t("identity.more")}
        loadingLabel={t("shell.loading")}
      />
    </div>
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
      <div className="flex flex-col gap-3">
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <p className="text-sm text-muted-foreground">
            {t(disabled ? "identity.action.enable.help" : "identity.action.disable.help")}
          </p>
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
        </div>
      </div>
    </Allowed>
  );
}
