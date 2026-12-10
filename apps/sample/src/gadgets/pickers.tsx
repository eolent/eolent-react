import { useCallback } from "react";
import type { ReactNode } from "react";
import { useT } from "@eolent/shell";
import { EntityPicker } from "@eolent/shell/forms";
import { useBenchClient } from "./client.tsx";

interface PickerProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly disabled?: boolean;
  /** The text of the "none" choice; a form that needs a choice leaves it out. */
  readonly emptyLabel?: string;
  readonly error?: string | undefined;
}

// The bench lists have no search of their own: the first hundred, narrowed here. A real list searches in the backend.
const matches = (name: string, query: string): boolean => name.toLowerCase().includes(query.toLowerCase());

export function GadgetPicker(props: PickerProps & { readonly except?: string }): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const { except } = props;
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {
      const page = await client.get("/api/v1/gadgets", { query: { limit: 100 }, signal });
      return {
        options: page.items.filter((item) => item.id !== except && matches(item.name, query)),
        more: page.nextCursor !== null,
      };
    },
    [client, except],
  );
  const read = useCallback(
    (id: string, signal: AbortSignal) =>
      client.get("/api/v1/gadgets/{gadgetId}", { path: { gadgetId: id }, signal }),
    [client],
  );
  return (
    <EntityPicker
      id={props.id}
      label={props.label}
      searchLabel={t("sample.gadgets.find.gadget")}
      moreLabel={t("sample.gadgets.find.more")}
      value={props.value}
      onChange={props.onChange}
      search={search}
      read={read}
      disabled={props.disabled === true}
      emptyLabel={props.emptyLabel}
      error={props.error}
    />
  );
}

export function WidgetPicker(props: PickerProps): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const search = useCallback(
    async (query: string, signal: AbortSignal) => {
      const page = await client.get("/api/v1/widgets", { query: { limit: 100 }, signal });
      return {
        options: page.items.filter((item) => matches(item.name, query)),
        more: page.nextCursor !== null,
      };
    },
    [client],
  );
  const read = useCallback(
    (id: string, signal: AbortSignal) =>
      client.get("/api/v1/widgets/{widgetId}", { path: { widgetId: id }, signal }),
    [client],
  );
  return (
    <EntityPicker
      id={props.id}
      label={props.label}
      searchLabel={t("sample.gadgets.find.widget")}
      moreLabel={t("sample.gadgets.find.more")}
      value={props.value}
      onChange={props.onChange}
      search={search}
      read={read}
      disabled={props.disabled === true}
      error={props.error}
    />
  );
}
