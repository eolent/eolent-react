import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Allowed } from "@eolent/core/react";
import { ifMatch } from "@eolent/api-client";
import {
  RecordLink,
  RecordSection,
  useCreateRequest,
  pageParameters,
  useListPage,
  useSelectedRecord,
  useT,
} from "@eolent/shell";
import { hasErrorCode, problemOf, useNamesById } from "@eolent/shell/data";
import type { FieldSpec } from "@eolent/shell/forms";
import { Badge, Button, Dialog, Page } from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useBenchClient } from "./client.tsx";
import type { Gadget, GadgetFilterable, GadgetSortable, NewGadget } from "./client.tsx";
import { NewGadgetForm, NewLinkForm, nameTaken, useGadgetSpecs } from "./forms.tsx";
import { GadgetPicker } from "./pickers.tsx";
import { Hierarchy, Links } from "./related.tsx";

const sortable: readonly GadgetSortable[] = ["name"];
const filterable: readonly GadgetFilterable[] = ["active"];

/** The gadgets of the tenant, and the record of the one in the address (`/gadgets/<id>`). */
export function GadgetsPage(): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const [creating, setCreating] = useState(false);
  useCreateRequest(() => {
    setCreating(true);
  });
  const readName = useMemo(
    () => async (id: string, signal: AbortSignal) =>
      (await client.get("/api/v1/gadgets/{gadgetId}", { path: { gadgetId: id }, signal })).name,
    [client],
  );
  // The bench's list has no filter[id], so an export reads the names one by one, like the screen.
  const parentNames = useMemo(() => ({ one: readName }), [readName]);
  // The cells read the parents' names through a ref: the names come from the rows the page loaded, after the columns are made.
  const parentName = useRef<(id: string) => string>(() => "");
  const columns = useCallback(
    (open: (id: string) => void): readonly GridColumn<Gadget>[] => [
      {
        id: "name",
        header: t("sample.gadgets.name"),
        hideable: false,
        sortable: true,
        cell: (gadget) => (
          <RecordLink
            base="/gadgets"
            id={gadget.id}
            variant="ghost"
            size="sm"
            onSelect={() => {
              open(gadget.id);
            }}
          >
            {gadget.name}
          </RecordLink>
        ),
      },
      {
        id: "parentId",
        header: t("sample.gadgets.parent"),
        cell: (gadget) => (gadget.parentId === null ? "" : parentName.current(gadget.parentId)),
      },
      { id: "countryCode", header: t("sample.gadgets.country"), cell: (gadget) => gadget.countryCode ?? "" },
      {
        id: "currencyCode",
        header: t("sample.gadgets.currency"),
        cell: (gadget) => gadget.currencyCode ?? "",
      },
      {
        id: "active",
        header: t("sample.gadgets.state"),
        filter: {
          kind: "select",
          options: [
            { value: "true", label: t("sample.gadgets.active") },
            { value: "false", label: t("sample.gadgets.inactive") },
          ],
        },
        cell: (gadget) => <State active={gadget.active} />,
        value: (gadget) => t(gadget.active ? "sample.gadgets.active" : "sample.gadgets.inactive"),
      },
    ],
    [t],
  );
  const page = useListPage<Gadget, GadgetSortable, GadgetFilterable>({
    title: t("sample.gadgets.title"),
    sortable,
    filterable,
    base: "/gadgets",
    deps: [client],
    load: (query, signal) =>
      client.get("/api/v1/gadgets", {
        query: pageParameters(query, 25),
        sort: query.sort,
        filter: query.filter,
        signal,
      }),
    columns,
    exportNames: { parentId: parentNames },
    getRowId: (gadget) => gadget.id,
    empty: { none: t("sample.gadgets.none") },
    actions: (
      <Allowed permission="Gadgets.Gadgets.Create">
        <Button
          onClick={() => {
            setCreating(true);
          }}
        >
          {t("sample.gadgets.new")}
        </Button>
      </Allowed>
    ),
    detail: (id, close, controls) => <GadgetDetail id={id} onChanged={controls.reload} onClose={close} />,
    dialogs: (controls) => (
      <Dialog
        open={creating}
        title={t("sample.gadgets.new")}
        onClose={() => {
          setCreating(false);
        }}
      >
        <NewGadgetForm
          onCreated={(id) => {
            setCreating(false);
            controls.setSelected(id);
            controls.reload();
          }}
          onCancel={() => {
            setCreating(false);
          }}
        />
      </Dialog>
    ),
  });
  parentName.current = useNamesById(
    page.items.flatMap((gadget) => (gadget.parentId === null ? [] : [gadget.parentId])),
    readName,
  );
  return page.element;
}

function State(props: { readonly active: boolean }): ReactNode {
  const t = useT();
  return (
    <Badge variant={props.active ? "default" : "secondary"}>
      {t(props.active ? "sample.gadgets.active" : "sample.gadgets.inactive")}
    </Badge>
  );
}

/** A gadget with the name of its parent, which the API gives only by its id. */
type GadgetRecord = Gadget & { readonly parentName: string | undefined };

function GadgetDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const texts = useGadgetSpecs();
  // The name the backend refused because another gadget has it: the form then asks whether this is a different one, and the answer is sent only for that name.
  const [taken, setTaken] = useState<string | undefined>(undefined);
  const fields: readonly FieldSpec[] = [
    {
      name: "active",
      label: t("sample.gadgets.state"),
      display: "badge",
      readOnly: true,
      tones: { true: "default" },
      options: [
        { value: "true", label: t("sample.gadgets.active") },
        { value: "false", label: t("sample.gadgets.inactive") },
      ],
    },
    ...texts,
    {
      name: "parentId",
      label: t("sample.gadgets.parent"),
      display: "record",
      recordBase: "/gadgets",
      labelField: "parentName",
      picker: (field) => (
        <GadgetPicker {...field} emptyLabel={t("sample.gadgets.noParent")} except={props.id} />
      ),
    },
    ...(taken === undefined
      ? []
      : [
          {
            name: "confirmDistinct",
            label: t("sample.gadgets.distinct"),
            type: "checkbox",
            formOnly: true,
          } as const,
        ]),
  ];
  const act = (action: "deactivate" | "reactivate") => (gadget: Gadget) =>
    client.post(`/api/v1/gadgets/{gadgetId}/actions/${action}`, {
      path: { gadgetId: gadget.id },
      headers: { "If-Match": ifMatch(gadget) },
    });
  return (
    <RecordSection<GadgetRecord>
      load={async (signal) => {
        const read = (gadgetId: string) =>
          client.get("/api/v1/gadgets/{gadgetId}", { path: { gadgetId }, signal });
        const gadget = await read(props.id);
        // A parent that cannot be read is shown by its id.
        const parentName =
          gadget.parentId === null
            ? undefined
            : await read(gadget.parentId).then(
                (parent) => parent.name,
                () => undefined,
              );
        return { ...gadget, parentName };
      }}
      title={(gadget) => gadget.name}
      fields={fields}
      stateField="active"
      actions={[
        {
          id: "deactivate",
          label: t("sample.gadgets.deactivate"),
          permission: "Gadgets.Gadgets.Deactivate",
          shown: (gadget) => gadget.active,
          ask: (gadget) => ({
            title: t("sample.gadgets.deactivate.title", { name: gadget.name }),
            detail: t("sample.gadgets.deactivate.detail"),
            confirmLabel: t("sample.gadgets.deactivate"),
          }),
          run: act("deactivate"),
        },
        {
          id: "reactivate",
          label: t("sample.gadgets.reactivate"),
          permission: "Gadgets.Gadgets.Deactivate",
          shown: (gadget) => !gadget.active,
          run: act("reactivate"),
        },
      ]}
      update={{
        permission: "Gadgets.Gadgets.Update",
        save: async (gadget, { confirmDistinct, ...changes }) => {
          const name = changes.name ?? gadget.name;
          try {
            const saved = await client.patch("/api/v1/gadgets/{gadgetId}", {
              path: { gadgetId: gadget.id },
              body: {
                ...(changes as unknown as Partial<NewGadget>),
                ...(confirmDistinct === "true" && name === taken ? { confirmDistinct: true } : {}),
              },
              headers: { "If-Match": ifMatch(gadget) },
            });
            setTaken(undefined);
            return saved;
          } catch (error) {
            if (hasErrorCode(problemOf(error), nameTaken)) {
              setTaken(name);
            }
            throw error;
          }
        },
      }}
      related={[
        {
          id: "links",
          title: t("sample.gadgets.links"),
          permission: "Gadgets.Links.Read",
          render: (gadget) => <Links gadget={gadget} />,
        },
        {
          id: "hierarchy",
          title: t("sample.gadgets.hierarchy"),
          permission: "Gadgets.Gadgets.Read",
          render: (gadget) => <Hierarchy gadget={gadget} />,
        },
      ]}
      onChanged={props.onChanged}
      onClose={props.onClose}
    />
  );
}

/** "New link" of the create menu: the form with the gadget to choose, then that gadget's record. */
export function NewLinkPage(): ReactNode {
  const t = useT();
  const [, open] = useSelectedRecord("/gadgets");
  return (
    <Page title={t("sample.gadgets.link.new")}>
      <NewLinkForm
        onCreated={open}
        onCancel={() => {
          open(undefined);
        }}
      />
    </Page>
  );
}
