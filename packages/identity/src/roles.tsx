import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { ifMatch } from "@eolent/api-client";
import { Allowed, usePermission } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  useAsk,
  useCreateRequest,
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
  LoadMore,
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
import type { PermissionItem, RoleResponse } from "./types.ts";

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
  const client = useClient();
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
        signal,
      }),
    [client],
  );
  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle as="h1">{t("identity.roles.title")}</CardTitle>
          <Allowed permission="Identity.Roles.Create">
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              {t("identity.roles.new")}
            </Button>
          </Allowed>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {list.problem === undefined ? null : <ProblemAlert problem={list.problem} onRetry={list.reload} />}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("identity.field.name")}</TableHead>
                <TableHead>{t("identity.field.description")}</TableHead>
                <TableHead>{t("identity.field.permissions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((role) => (
                <TableRow key={role.id} aria-selected={role.id === selected}>
                  <TableCell>
                    <RecordLink
                      base="/roles"
                      id={role.id}
                      className={buttonVariants({ variant: "ghost", size: "sm" })}
                      onSelect={() => {
                        setSelected(role.id);
                      }}
                    >
                      {role.name}
                    </RecordLink>{" "}
                    {role.isAdministrator ? <Badge>{t("identity.role.administrator")}</Badge> : null}
                  </TableCell>
                  <TableCell>{role.description ?? ""}</TableCell>
                  <TableCell>{role.permissions.length}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.loading && list.items.length === 0 ? <Spinner label={t("shell.loading")} /> : null}
          {!list.loading && list.items.length === 0 && list.problem === undefined ? (
            <EmptyState>{t("identity.roles.none")}</EmptyState>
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
    </div>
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
      className="flex flex-col gap-4"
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
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle as="h2">
          {role.name} {role.isAdministrator ? <Badge>{t("identity.role.administrator")}</Badge> : null}
        </CardTitle>
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("identity.close")}
        </Button>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {role.isAdministrator ? (
          <p className="text-sm text-muted-foreground">{t("identity.role.admin.note")}</p>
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
      </CardContent>
    </Card>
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
      className="flex flex-col gap-4"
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
        <div className="flex justify-end">
          <Button type="submit" disabled={change.pending || unchanged}>
            {t("identity.save")}
          </Button>
        </div>
      ) : null}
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
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        {t(props.role.isAdministrator ? "identity.permissions.admin" : "identity.permissions.help")}
      </p>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      {groups.length === 0 ? <EmptyState>{t("identity.permissions.none")}</EmptyState> : null}
      {groups.map((group) => (
        <fieldset key={group.head.name} className="flex flex-col gap-1 rounded-md border border-border p-3">
          <legend className="px-1 text-xs uppercase tracking-wide text-muted-foreground">
            {group.module}
          </legend>
          {[{ item: group.head, depth: 0 }, ...group.members].map(({ item, depth }) => (
            <label
              key={item.name}
              className={`flex items-center gap-2 ${depth === 0 ? "font-medium" : ""}`}
              style={depth === 0 ? undefined : { marginLeft: `${String(depth * 1.5)}rem` }}
            >
              <input
                type="checkbox"
                checked={isHeld(item.name)}
                disabled={locked}
                onChange={(event) => {
                  toggle(item.name, event.target.checked);
                }}
              />
              <span>{item.name}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </div>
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
      <div className="flex flex-col gap-3">
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
          <p className="text-sm text-muted-foreground">{t("identity.action.deleteRole.help")}</p>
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
        </div>
      </div>
    </Allowed>
  );
}
