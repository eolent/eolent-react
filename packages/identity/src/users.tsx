import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { FilterableProperties, SortableProperties } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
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
import { useChange, useList } from "@eolent/shell/data";
import { Fields, FormActions, useValidation } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, Choice, Dialog, EmptyState, LoadMore, Spinner, Stack, Text } from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import { asInviteBody } from "./types.ts";
import type { UserResponse } from "./types.ts";

const statuses = ["invited", "active", "disabled"] as const;

type UsersPath = "/api/v1/users";
type UserRow = UserResponse;
// What the list declares (x-eolent-sortable and x-eolent-filterable); the search `q` is the list's own parameter and stays in the toolbar.
const sortable: readonly SortableProperties[UsersPath][] = ["createdAt"];
const filterable: readonly FilterableProperties[UsersPath][] = ["status", "awaitingMove"];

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
  const [inviting, setInviting] = useState(false);
  // While the invitation is on its way the dialog cannot be closed: closing it would drop the form's idempotency key, and a second try would be a second invitation.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setInviting(true);
  });
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<UserRow>[] => [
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
              open(user.id);
            }}
          >
            {user.displayName ?? user.email}
          </RecordLink>
        ),
        value: (user) => user.displayName ?? user.email,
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
        value: (user) =>
          (statuses as readonly string[]).includes(user.status)
            ? t(`identity.status.${user.status}`)
            : user.status,
      },
      {
        id: "awaitingMove",
        header: t("identity.field.awaitingMove"),
        filter: {
          kind: "select",
          anyLabel: t("identity.awaitingMove.any"),
          options: [
            { value: "true", label: t("identity.awaitingMove.yes") },
            { value: "false", label: t("identity.awaitingMove.no") },
          ],
        },
        // The badge only where somebody is waiting: a list with nobody to move shows an empty column, as it should.
        cell: (user) =>
          user.awaitingMove ? <Badge variant="secondary">{t("identity.awaitingMove.badge")}</Badge> : null,
        value: (user) => (user.awaitingMove ? t("identity.awaitingMove.badge") : ""),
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
  const gridLabels = useMemo(() => ({ any: t("identity.status.any") }), [t]);
  // The search is in the address (`?q=jana`); the sort and the column filters are too (`?sort=-createdAt&filter[status]=disabled`), so a filtered list can be linked and reloaded.
  return (
    <ListPage<UserRow, SortableProperties[UsersPath], FilterableProperties[UsersPath]>
      title={t("identity.users.title")}
      sortable={sortable}
      filterable={filterable}
      searchable
      searchLabel={t("identity.search")}
      base="/users"
      deps={[client]}
      load={(query, signal) => {
        const status = query.filter.status;
        const awaitingMove = query.filter.awaitingMove;
        const filter = {
          ...(status === undefined || status === "" ? {} : { status }),
          ...(awaitingMove === "true" || awaitingMove === "false" ? { awaitingMove } : {}),
        };
        return client.get("/api/v1/users", {
          query: {
            ...pageParameters(query, 25),
            ...(query.q === undefined ? {} : { q: query.q }),
          },
          sort: query.sort,
          ...(Object.keys(filter).length === 0 ? {} : { filter }),
          signal,
        });
      }}
      columns={columns}
      getRowId={(user) => user.id}
      gridLabels={gridLabels}
      empty={{ none: t("identity.users.none"), noMatch: t("identity.empty") }}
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
      detail={(id, close, page) => <UserDetail id={id} onChanged={page.reload} onClose={close} />}
      dialogs={(page) => (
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
              page.setSelected(id);
              page.reload();
            }}
            onCancel={() => {
              setInviting(false);
            }}
          />
        </Dialog>
      )}
    />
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

/** A user with the number of roles they hold: shown also to a person who may not read the roles themselves. */
type UserRecord = UserResponse & { readonly roleCount: number };

function useDetailSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    {
      name: "displayName",
      label: t("identity.field.displayName"),
      help: t("identity.help.displayName"),
      maxLength: 200,
    },
    { name: "email", label: t("identity.field.email"), readOnly: true },
    {
      name: "status",
      label: t("identity.field.status"),
      display: "badge",
      readOnly: true,
      options: statuses.map((value) => ({ value, label: t(`identity.status.${value}`) })),
      tones: { invited: "secondary", active: "default", disabled: "secondary" },
    },
    { name: "roleCount", label: t("identity.field.roles"), display: "number", readOnly: true },
    { name: "awaitingMove", label: t("identity.field.awaitingMove"), display: "boolean", readOnly: true },
    { name: "lastSeenAt", label: t("identity.field.lastSeenAt"), display: "datetime", readOnly: true },
    { name: "createdAt", label: t("identity.field.createdAt"), display: "datetime", readOnly: true },
  ];
}

/** The open user (`/users/<id>`): a `RecordSection` with the state beside the name, _Disable_ or _Enable_, _Edit_ (the name) and the roles as a related part. */
function UserDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const mayAssign = usePermission("Identity.Users.AssignRoles");
  // A new e-mail address may be given only by a caller who holds `Identity.Users.ResetSignIn.NewAddress` (hub plan reset-new-address-permission). The field is a convenience; the backend decides, and a refusal is shown as it answers
  // (403 Eolent.PermissionNotHeld).
  const mayGiveAddress = usePermission("Identity.Users.ResetSignIn.NewAddress");
  // What the confirmation's field holds; it starts empty each time the question opens (`ResetAddress` writes it).
  const newEmail = useRef("");
  const fields = useDetailSpecs();
  return (
    <RecordSection<UserRecord>
      key={props.id}
      load={async (signal) => {
        const user = await client.get("/api/v1/users/{userId}", { path: { userId: props.id }, signal });
        return { ...user, roleCount: user.roleIds.length };
      }}
      title={(user) => user.displayName ?? user.email}
      fields={fields}
      stateField="status"
      actions={[
        {
          id: "disable",
          label: t("identity.action.disable"),
          permission: "Identity.Users.Disable",
          shown: (user) => user.status !== "disabled",
          ask: (user) => ({
            title: t("identity.disable.title", { name: user.displayName ?? user.email }),
            detail: t("identity.disable.detail"),
            confirmLabel: t("identity.action.disable"),
          }),
          success: t("identity.disabled"),
          run: (user) => client.post("/api/v1/users/{userId}/actions/disable", { path: { userId: user.id } }),
        },
        {
          id: "resetSignIn",
          label: t("identity.action.resetSignIn"),
          permission: "Identity.Users.ResetSignIn",
          // The backend refuses a disabled user (409 Identity.Users.ResetDisabled): enable it first.
          shown: (user) => user.status !== "disabled",
          ask: (user) => ({
            title: t("identity.resetSignIn.title", { name: user.displayName ?? user.email }),
            detail: (
              <ResetSignInQuestion
                mayGiveAddress={mayGiveAddress}
                onAddress={(value) => {
                  newEmail.current = value;
                }}
              />
            ),
            confirmLabel: t("identity.action.resetSignIn"),
          }),
          success: t("identity.resetSignIn.done"),
          run: (user) => {
            const email = mayGiveAddress ? newEmail.current.trim() : "";
            return client.post("/api/v1/users/{userId}/actions/reset-sign-in", {
              path: { userId: user.id },
              body: email === "" ? {} : { email },
            });
          },
        },
        {
          id: "enable",
          label: t("identity.action.enable"),
          permission: "Identity.Users.Disable",
          shown: (user) => user.status === "disabled",
          success: t("identity.enabled"),
          run: (user) => client.post("/api/v1/users/{userId}/actions/enable", { path: { userId: user.id } }),
        },
      ]}
      update={{
        permission: "Identity.Users.Update",
        save: (user, changes) =>
          client.patch("/api/v1/users/{userId}", {
            path: { userId: user.id },
            body: changes,
            headers: { "If-Match": ifMatch(user) },
          }),
      }}
      related={[
        {
          id: "roles",
          title: t("identity.field.roles"),
          permission: "Identity.Roles.Read",
          render: (user, changed) => <UserRoles user={user} mayAssign={mayAssign} onChanged={changed} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

/** What the reset of one person's sign-in does, said plainly, and for a caller who may give one, the optional new address. */
function ResetSignInQuestion(props: {
  readonly mayGiveAddress: boolean;
  readonly onAddress: (value: string) => void;
}): ReactNode {
  const t = useT();
  const { onAddress } = props;
  const [value, setValue] = useState("");
  useEffect(() => {
    // The question opens with an empty field, whatever an earlier one held.
    onAddress("");
  }, [onAddress]);
  const specs = useMemo<readonly FieldSpec[]>(
    () => [
      {
        name: "email",
        label: t("identity.resetSignIn.email"),
        help: t("identity.resetSignIn.emailHelp"),
        type: "email",
        maxLength: 320,
      },
    ],
    [t],
  );
  return (
    <Stack gap="md">
      <Text size="base">{t("identity.resetSignIn.detail")}</Text>
      <Text size="base" tone="muted">
        {t("identity.resetSignIn.warning")}
      </Text>
      {props.mayGiveAddress ? (
        <Fields
          prefix="reset-sign-in"
          specs={specs}
          values={{ email: value }}
          errors={{}}
          onChange={(_name, next) => {
            setValue(next);
            onAddress(next);
          }}
        />
      ) : null}
    </Stack>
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
  // Everyone is held by every active user and is never assigned (the server refuses it): it is not offered.
  const assignable = roles.items.filter((role) => !role.isEveryone);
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
      {roles.loading && assignable.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
      {!roles.loading && !roles.hasMore && assignable.length === 0 && roles.problem === undefined ? (
        <EmptyState>{t("identity.userRoles.none")}</EmptyState>
      ) : null}
      <Stack as="ul" gap="sm">
        {assignable.map((role) => (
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
