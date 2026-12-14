import { useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Allowed } from "@eolent/core/react";
import {
  ProblemAlert,
  RecordLink,
  useCreateRequest,
  useListPage,
  useSelectedRecord,
  useT,
} from "@eolent/shell";
import { useNamesById, useResource } from "@eolent/shell/data";
import { Badge, Button, Dialog, Page, Section, Spinner, Tabs } from "@eolent/ui";
import type { GridColumn } from "@eolent/ui";
import { useBenchClient } from "./client.tsx";
import type { Gadget, GadgetFilterable, GadgetSortable } from "./client.tsx";
import { NewGadgetForm, NewLinkForm } from "./forms.tsx";
import { DetailsTab, HierarchyTab, LinksTab } from "./tabs.tsx";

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
        query: { limit: 25, ...(query.cursor === undefined ? {} : { cursor: query.cursor }) },
        sort: query.sort,
        filter: query.filter,
        signal,
      }),
    columns,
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

function GadgetDetail(props: {
  readonly id: string;
  readonly onChanged: () => void;
  readonly onClose: () => void;
}): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const [tab, setTab] = useState("details");
  const { result, reload } = useResource(
    (signal) => client.get("/api/v1/gadgets/{gadgetId}", { path: { gadgetId: props.id }, signal }),
    [client, props.id],
  );
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const gadget = result.value;
  return (
    <Section
      title={
        <>
          {gadget.name} <State active={gadget.active} />
        </>
      }
      actions={
        <Button variant="outline" size="sm" onClick={props.onClose}>
          {t("sample.gadgets.close")}
        </Button>
      }
    >
      <Tabs
        label={t("sample.gadgets.sections")}
        value={tab}
        onValueChange={setTab}
        tabs={[
          { id: "details", label: t("sample.gadgets.tab.details") },
          { id: "links", label: t("sample.gadgets.tab.links") },
          { id: "hierarchy", label: t("sample.gadgets.tab.hierarchy") },
        ]}
      >
        {tab === "details" ? (
          <DetailsTab
            gadget={gadget}
            onReload={reload}
            onSaved={() => {
              reload();
              props.onChanged();
            }}
          />
        ) : null}
        {tab === "links" ? <LinksTab gadget={gadget} /> : null}
        {tab === "hierarchy" ? <HierarchyTab gadget={gadget} /> : null}
      </Tabs>
    </Section>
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
