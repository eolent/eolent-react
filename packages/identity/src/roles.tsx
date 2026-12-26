import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import type { SortableProperties } from "@eolent/api-client";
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
import { useChange, useResource } from "@eolent/shell/data";
import { Fields, FormActions, useValidation } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Badge, Button, Choice, Dialog, EmptyState, Fieldset, Spinner, Stack, Text } from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import type { PermissionItem, RoleResponse } from "./types.ts";

type RolesPath = "/api/v1/roles";
// What the list declares (x-eolent-sortable): the roles can be sorted by when they were created, and none of their properties is filterable.
const sortable: readonly SortableProperties[RolesPath][] = ["createdAt"];

/** The built-in roles (tenant administrator, Everyone) are evaluated, not stored: they cannot be edited, deleted, granted to or assigned. */
function isBuiltIn(role: RoleResponse): boolean {
  return role.isAdministrator || role.isEveryone;
}

function RoleBadge(props: { readonly role: RoleResponse }): ReactNode {
  const t = useT();
  if (props.role.isAdministrator) {
    return <Badge>{t("identity.role.administrator")}</Badge>;
  }
  return props.role.isEveryone ? <Badge>{t("identity.role.everyone")}</Badge> : null;
}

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

/** The roles of the tenant: the list, the form of a new one, and the detail of the selected one (`/roles/<id>`) with the grid of its permissions. */
export function RolesPage(): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  const [creating, setCreating] = useState(false);
  // While the new role is on its way the dialog cannot be closed: closing it would drop the form's idempotency key.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<RoleResponse>[] => [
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
                open(role.id);
              }}
            >
              {role.name}
            </RecordLink>{" "}
            <RoleBadge role={role} />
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
  return (
    <ListPage<RoleResponse, SortableProperties[RolesPath], never>
      title={t("identity.roles.title")}
      sortable={sortable}
      filterable={[]}
      base="/roles"
      deps={[client]}
      load={(query, signal) =>
        client.get("/api/v1/roles", {
          query: pageParameters(query, 50),
          sort: query.sort,
          signal,
        })
      }
      columns={columns}
      getRowId={(role) => role.id}
      empty={{ none: t("identity.roles.none") }}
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
      detail={(id, close, page) => (
        <RoleDetail
          id={id}
          onChanged={page.reload}
          onClose={() => {
            close();
            // A grant or a removal changed the permission count shown in the list: it is read again when the detail closes, not after every tick (which would empty the list and drop its pages).
            page.reload();
          }}
        />
      )}
      dialogs={(page) => (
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

/** The open role (`/roles/<id>`): a `RecordSection` with _Edit_ (name and description), _Delete role_ and the grid of its permissions as a related part. The tenant administrator role and the Everyone role have neither _Edit_ nor _Delete role_. */
function RoleDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const fields = useRoleSpecs();
  return (
    <RecordSection<RoleResponse>
      key={props.id}
      load={(signal) => client.get("/api/v1/roles/{roleId}", { path: { roleId: props.id }, signal })}
      title={(role) => (
        <>
          {role.name} <RoleBadge role={role} />
        </>
      )}
      fields={fields}
      update={{
        permission: "Identity.Roles.Update",
        shown: (role) => !isBuiltIn(role),
        save: (role, changes) =>
          client.patch("/api/v1/roles/{roleId}", {
            path: { roleId: role.id },
            body: changes,
            headers: { "If-Match": ifMatch(role) },
          }),
      }}
      remove={{
        id: "delete",
        label: t("identity.action.deleteRole"),
        permission: "Identity.Roles.Delete",
        shown: (role) => !isBuiltIn(role),
        ask: (role) => ({
          title: t("identity.deleteRole.title", { name: role.name }),
          detail: t("identity.deleteRole.detail"),
          confirmLabel: t("identity.action.deleteRole"),
        }),
        success: t("identity.roleDeleted"),
        run: async (role) => {
          await client.delete("/api/v1/roles/{roleId}", { path: { roleId: role.id } });
          // The answer is 204 with no body: this value says that it went through.
          return true;
        },
      }}
      related={[
        {
          id: "permissions",
          title: t("identity.field.permissions"),
          permission: "Identity.Roles.Read",
          render: (role, changed) => <PermissionGrid role={role} onChanged={changed} />,
        },
      ]}
      onChanged={props.onChanged}
      onRemoved={props.onClose}
      onClose={props.onClose}
    />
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
  // The administrator role holds every permission, and is evaluated, not stored; Everyone lists the permissions it holds, which nobody can change.
  const isHeld = (name: string): boolean => props.role.isAdministrator || (shown[name] ?? held.has(name));
  const locked = !mayGrant || isBuiltIn(props.role) || change.pending;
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
        {t(
          props.role.isAdministrator
            ? "identity.role.admin.note"
            : props.role.isEveryone
              ? "identity.role.everyone.note"
              : "identity.permissions.help",
        )}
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
