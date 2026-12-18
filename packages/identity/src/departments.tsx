import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { ApiError, ifMatch } from "@eolent/api-client";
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
import { hasErrorCode, useChange, useList, useResource } from "@eolent/shell/data";
import { Fields, FormActions, useValidation } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  FormField,
  LoadMore,
  Select,
  Spinner,
  Stack,
  Text,
} from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useClient } from "./client.tsx";
import type { DepartmentMember, DepartmentResponse } from "./types.ts";

type DepartmentsPath = "/api/v1/departments";
// What the list declares (x-eolent-sortable): the departments can be sorted by when they were created, and none of their properties is filterable.
const sortable: readonly SortableProperties[DepartmentsPath][] = ["createdAt"];

const nameTakenCode = "Identity.Departments.NameTaken";

/** A refusal for a name that is taken (409) becomes a validation problem on the `name` field, so a form shows it under the field. Anything else passes through. */
function nameTakenOnField<T>(call: Promise<T>, message: string): Promise<T> {
  return call.catch((error: unknown) => {
    if (
      error instanceof ApiError &&
      (error.code === nameTakenCode || hasErrorCode(error.problem, nameTakenCode))
    ) {
      throw new ApiError({
        ...error.problem,
        errors: [{ pointer: "/name", code: nameTakenCode, detail: message }] as unknown as NonNullable<
          typeof error.problem.errors
        >,
      });
    }
    throw error;
  });
}

function useDepartmentSpecs(): readonly FieldSpec[] {
  const t = useT();
  return [
    {
      name: "name",
      label: t("identity.field.name"),
      help: t("identity.help.departmentName"),
      required: true,
      maxLength: 200,
    },
  ];
}

/** The state of a department as the badge shows it. */
function StateBadge(props: { readonly active: boolean }): ReactNode {
  const t = useT();
  return (
    <Badge variant={props.active ? "default" : "secondary"}>
      {t(props.active ? "identity.department.active" : "identity.department.inactive")}
    </Badge>
  );
}

/** The departments of the tenant: the list, the form of a new one, and the detail of the selected one (`/departments/<id>`) with its members. */
export function DepartmentsPage(): ReactNode {
  const t = useT();
  const date = useDate();
  const client = useClient();
  const [creating, setCreating] = useState(false);
  // While the new department is on its way the dialog cannot be closed: closing it would drop the form's idempotency key.
  const [busy, setBusy] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<DepartmentResponse>[] => [
      {
        id: "name",
        header: t("identity.field.name"),
        hideable: false,
        cell: (department) => (
          <RecordLink
            base="/departments"
            id={department.id}
            variant="ghost"
            size="sm"
            onSelect={() => {
              open(department.id);
            }}
          >
            {department.name}
          </RecordLink>
        ),
        value: (department) => department.name,
      },
      {
        id: "state",
        header: t("identity.field.status"),
        cell: (department) => <StateBadge active={department.isActive} />,
        value: (department) =>
          t(department.isActive ? "identity.department.active" : "identity.department.inactive"),
      },
      {
        id: "createdAt",
        header: t("identity.field.createdAt"),
        sortable: true,
        cell: (department) => date(department.createdAt),
      },
    ],
    [t, date],
  );
  return (
    <ListPage<DepartmentResponse, SortableProperties[DepartmentsPath], never>
      title={t("identity.departments.title")}
      sortable={sortable}
      filterable={[]}
      base="/departments"
      deps={[client]}
      load={(query, signal) =>
        client.get("/api/v1/departments", {
          query: pageParameters(query, 50),
          sort: query.sort,
          signal,
        })
      }
      columns={columns}
      getRowId={(department) => department.id}
      empty={{ none: t("identity.departments.none") }}
      actions={
        <Allowed permission="Identity.Departments.Create">
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            {t("identity.departments.new")}
          </Button>
        </Allowed>
      }
      detail={(id, close, page) => <DepartmentDetail id={id} onChanged={page.reload} onClose={close} />}
      dialogs={(page) => (
        <Dialog
          open={creating}
          dismissible={!busy}
          title={t("identity.departments.new")}
          onClose={() => {
            setCreating(false);
          }}
        >
          <NewDepartment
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

function NewDepartment(props: {
  readonly onPending: (pending: boolean) => void;
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const specs = useDepartmentSpecs();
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
        void change
          .run(
            (key) =>
              nameTakenOnField(
                client.post("/api/v1/departments", {
                  body: { name: (values.name ?? "").trim() },
                  headers: { "Idempotency-Key": key },
                }),
                t("identity.department.nameTaken"),
              ),
            { create: true },
          )
          .then((department) => {
            if (department !== undefined) {
              props.onCreated(department.id);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="new-department"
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
        {change.problem === undefined || Object.keys(change.fields).length > 0 ? null : (
          <ProblemAlert problem={change.problem} />
        )}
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

/** A department with its state as the text the badge shows (the API has a boolean). */
type DepartmentRecord = DepartmentResponse & { readonly state: "active" | "inactive" };

function useDetailSpecs(): readonly FieldSpec[] {
  const t = useT();
  const name = useDepartmentSpecs();
  return [
    ...name,
    {
      name: "state",
      label: t("identity.field.status"),
      display: "badge",
      readOnly: true,
      options: [
        { value: "active", label: t("identity.department.active") },
        { value: "inactive", label: t("identity.department.inactive") },
      ],
      tones: { active: "default", inactive: "secondary" },
    },
    { name: "createdAt", label: t("identity.field.createdAt"), display: "datetime", readOnly: true },
    { name: "updatedAt", label: t("identity.field.updatedAt"), display: "datetime", readOnly: true },
  ];
}

/** The open department (`/departments/<id>`): a `RecordSection` with the state beside the name, _Deactivate_ or _Reactivate_ (a department is never deleted), _Edit_ (the name) and the members as a related part. */
function DepartmentDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const fields = useDetailSpecs();
  const setActive = (department: DepartmentRecord, isActive: boolean): Promise<unknown> =>
    client.patch("/api/v1/departments/{departmentId}", {
      path: { departmentId: department.id },
      body: { isActive },
      headers: { "If-Match": ifMatch(department) },
    });
  return (
    <RecordSection<DepartmentRecord>
      key={props.id}
      load={async (signal) => {
        const department = await client.get("/api/v1/departments/{departmentId}", {
          path: { departmentId: props.id },
          signal,
        });
        return { ...department, state: department.isActive ? "active" : "inactive" };
      }}
      title={(department) => department.name}
      fields={fields}
      stateField="state"
      actions={[
        {
          id: "deactivate",
          label: t("identity.action.deactivateDepartment"),
          permission: "Identity.Departments.Update",
          shown: (department) => department.isActive,
          ask: (department) => ({
            title: t("identity.deactivateDepartment.title", { name: department.name }),
            detail: t("identity.deactivateDepartment.detail"),
            confirmLabel: t("identity.action.deactivateDepartment"),
          }),
          success: t("identity.departmentDeactivated"),
          run: (department) => setActive(department, false),
        },
        {
          id: "reactivate",
          label: t("identity.action.reactivateDepartment"),
          permission: "Identity.Departments.Update",
          shown: (department) => !department.isActive,
          success: t("identity.departmentReactivated"),
          run: (department) => setActive(department, true),
        },
      ]}
      update={{
        permission: "Identity.Departments.Update",
        save: (department, changes) =>
          nameTakenOnField(
            client.patch("/api/v1/departments/{departmentId}", {
              path: { departmentId: department.id },
              body: changes,
              headers: { "If-Match": ifMatch(department) },
            }),
            t("identity.department.nameTaken"),
          ),
      }}
      related={[
        {
          id: "members",
          title: t("identity.members.title"),
          permission: "Identity.Departments.Read",
          render: (department) => <Members department={department} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

const nameOf = (user: { readonly displayName: string | null; readonly email: string }): string =>
  user.displayName ?? user.email;

/** The members of a department with _Remove_ beside each, and, for a person who may change them and read users, a picker of the tenant's users that are not members yet. Each add or removal is one call. */
function Members(props: { readonly department: DepartmentRecord }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const mayChange = usePermission("Identity.Departments.Update");
  const mayReadUsers = usePermission("Identity.Users.Read");
  const departmentId = props.department.id;
  const members = useResource(
    (signal) => client.get("/api/v1/departments/{departmentId}/members", { path: { departmentId }, signal }),
    [client, departmentId],
  );
  const run = (call: () => Promise<unknown>): void => {
    void change
      .run(async () => {
        await call();
        // Both answer 204 with no body: the value that says it went through is this one.
        return true;
      })
      .then((done) => {
        if (done !== undefined) {
          members.reload();
        }
      });
  };
  if (members.result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (members.result.state === "failed") {
    return <ProblemAlert problem={members.result.problem} onRetry={members.reload} />;
  }
  const items: readonly DepartmentMember[] = members.result.value.items;
  return (
    <Stack gap="md">
      <Text size="base" tone="muted">
        {t("identity.members.help")}
      </Text>
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      {items.length === 0 ? <EmptyState>{t("identity.members.none")}</EmptyState> : null}
      <Stack as="ul" gap="sm">
        {items.map((member) => (
          <li key={member.id}>
            <Stack direction="horizontal" gap="sm" align="center" wrap>
              <Text as="span">{nameOf(member)}</Text>
              {member.displayName === null ? null : (
                <Text as="span" size="base" tone="muted">
                  {member.email}
                </Text>
              )}
              {mayChange ? (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={change.pending}
                  aria-label={t("identity.members.removeNamed", { name: nameOf(member) })}
                  onClick={() => {
                    run(() =>
                      client.delete("/api/v1/departments/{departmentId}/members/{userId}", {
                        path: { departmentId, userId: member.id },
                      }),
                    );
                  }}
                >
                  {t("identity.members.remove")}
                </Button>
              ) : null}
            </Stack>
          </li>
        ))}
      </Stack>
      {mayChange && mayReadUsers ? (
        <AddMember
          members={items}
          pending={change.pending}
          onAdd={(userId) => {
            run(() =>
              client.put("/api/v1/departments/{departmentId}/members/{userId}", {
                path: { departmentId, userId },
              }),
            );
          }}
        />
      ) : null}
    </Stack>
  );
}

/** The picker: the users of the tenant (read in pages of 100 until the person loads more) that are not members, and the button that adds the chosen one. */
function AddMember(props: {
  readonly members: readonly DepartmentMember[];
  readonly pending: boolean;
  readonly onAdd: (userId: string) => void;
}): ReactNode {
  const t = useT();
  const client = useClient();
  const [chosen, setChosen] = useState("");
  const users = useList(
    (cursor, signal) =>
      client.get("/api/v1/users", {
        query: { limit: 100, ...(cursor === undefined ? {} : { cursor }) },
        signal,
      }),
    [client],
  );
  const member = new Set(props.members.map((item) => item.id));
  const candidates = users.items.filter((user) => !member.has(user.id));
  // A user that has just been added is no longer a candidate: the choice is forgotten with it.
  const selected = candidates.some((user) => user.id === chosen) ? chosen : "";
  if (users.problem !== undefined) {
    return <ProblemAlert problem={users.problem} onRetry={users.reload} />;
  }
  if (users.loading && users.items.length === 0) {
    return <Spinner label={t("shell.loading")} />;
  }
  if (candidates.length === 0 && !users.hasMore) {
    return <Text tone="muted">{t("identity.members.noneToAdd")}</Text>;
  }
  return (
    <Stack gap="sm">
      <FormField htmlFor="department-member-picker" label={t("identity.members.pick")}>
        <Select
          id="department-member-picker"
          value={selected}
          disabled={props.pending}
          onChange={(event) => {
            setChosen(event.target.value);
          }}
        >
          <option value="">{t("identity.members.choose")}</option>
          {candidates.map((user) => (
            <option key={user.id} value={user.id}>
              {user.displayName === null ? user.email : `${user.displayName} (${user.email})`}
            </option>
          ))}
        </Select>
      </FormField>
      <LoadMore
        hasMore={users.hasMore}
        loading={users.loading}
        onMore={users.more}
        label={t("identity.more")}
        loadingLabel={t("shell.loading")}
      />
      <div>
        <Button
          disabled={props.pending || selected === ""}
          onClick={() => {
            props.onAdd(selected);
          }}
        >
          {t("identity.members.add")}
        </Button>
      </div>
    </Stack>
  );
}
