import { useState } from "react";
import type { ReactNode } from "react";
import { ProblemAlert, useIsoSuggestions, useT } from "@eolent/shell";
import { hasErrorCode, useChange } from "@eolent/shell/data";
import { Fields, FormActions, createBody } from "@eolent/shell/forms";
import type { FieldSpec, Values } from "@eolent/shell/forms";
import { Button, Choice, Stack, Text } from "@eolent/ui";
import { useBenchClient } from "./client.tsx";
import type { NewGadget, NewLink } from "./client.tsx";
import { GadgetPicker, WidgetPicker } from "./pickers.tsx";

/** The text fields of a gadget; the parent is a picker next to them. */
export function useGadgetSpecs(): readonly FieldSpec[] {
  const t = useT();
  const iso = useIsoSuggestions();
  return [
    { name: "name", label: t("sample.gadgets.name"), required: true },
    { name: "countryCode", label: t("sample.gadgets.country"), suggestions: iso.countries },
    { name: "currencyCode", label: t("sample.gadgets.currency"), suggestions: iso.currencies },
  ];
}

/** The question the backend asks of a second gadget with the same name: shown only after it refused, and the repeat carries the answer. */
export function Distinct(props: {
  readonly shown: boolean;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}): ReactNode {
  const t = useT();
  return props.shown ? (
    <Text as="div" size="base">
      <Choice
        label={t("sample.gadgets.distinct")}
        checked={props.checked}
        onChange={(event) => {
          props.onChange(event.target.checked);
        }}
      />
    </Text>
  ) : null;
}

export const nameTaken = "Gadgets.Gadget.NameTaken";

export function NewGadgetForm(props: {
  readonly onCreated: (id: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const specs = useGadgetSpecs();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const [distinct, setDistinct] = useState(false);
  const [asked, setAsked] = useState(false);
  // Once asked, the question stays while the person answers it and sends again.
  if (!asked && hasErrorCode(change.problem, nameTaken)) {
    setAsked(true);
  }
  const set = (name: string, value: string): void => {
    setValues((previous) => ({ ...previous, [name]: value }));
  };
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const body = createBody(values, ["name", "parentId", "countryCode", "currencyCode"]);
        void change
          .run(
            (key) =>
              client.post("/api/v1/gadgets", {
                body: { ...(body as unknown as NewGadget), confirmDistinct: distinct },
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((gadget) => {
            if (gadget !== undefined) {
              props.onCreated(gadget.id);
            }
          });
      }}
    >
      <Stack>
        <Fields
          prefix="new-gadget"
          specs={specs}
          values={values}
          errors={change.fields}
          disabled={change.pending}
          onChange={set}
        />
        <GadgetPicker
          id="new-gadget-parentId"
          label={t("sample.gadgets.parent")}
          emptyLabel={t("sample.gadgets.noParent")}
          value={values.parentId ?? ""}
          error={change.fields.parentId}
          disabled={change.pending}
          onChange={(id) => {
            set("parentId", id);
          }}
        />
        <Distinct shown={asked} checked={distinct} onChange={setDistinct} />
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        <FormActions>
          <Button variant="outline" onClick={props.onCancel}>
            {t("sample.gadgets.cancel")}
          </Button>
          <Button type="submit" disabled={change.pending}>
            {t("sample.gadgets.create")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}

/** A new dated link; without `gadgetId` the gadget is chosen here too. */
export function NewLinkForm(props: {
  readonly gadgetId?: string;
  readonly onCreated: (gadgetId: string) => void;
  readonly onCancel: () => void;
}): ReactNode {
  const t = useT();
  const client = useBenchClient();
  const change = useChange();
  const [values, setValues] = useState<Values>({});
  const gadgetId = props.gadgetId ?? values.gadgetId ?? "";
  const set = (name: string, value: string): void => {
    setValues((previous) => ({ ...previous, [name]: value }));
  };
  const specs: readonly FieldSpec[] = [
    { name: "validFrom", label: t("sample.gadgets.validFrom"), type: "date", required: true },
    { name: "validTo", label: t("sample.gadgets.validTo"), type: "date" },
  ];
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const body = createBody(values, ["widgetId", "validFrom", "validTo"]);
        void change
          .run(
            (key) =>
              client.post("/api/v1/gadgets/{gadgetId}/links", {
                path: { gadgetId },
                body: body as unknown as NewLink,
                headers: { "Idempotency-Key": key },
              }),
            { create: true },
          )
          .then((link) => {
            if (link !== undefined) {
              props.onCreated(link.gadgetId);
            }
          });
      }}
    >
      <Stack>
        {props.gadgetId === undefined ? (
          <GadgetPicker
            id="new-link-gadgetId"
            label={t("sample.gadgets.gadget")}
            value={gadgetId}
            disabled={change.pending}
            onChange={(id) => {
              set("gadgetId", id);
            }}
          />
        ) : null}
        <WidgetPicker
          id="new-link-widgetId"
          label={t("sample.gadgets.widget")}
          value={values.widgetId ?? ""}
          error={change.fields.widgetId}
          disabled={change.pending}
          onChange={(id) => {
            set("widgetId", id);
          }}
        />
        <Fields
          prefix="new-link"
          specs={specs}
          values={values}
          errors={change.fields}
          disabled={change.pending}
          onChange={set}
        />
        {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
        <FormActions>
          <Button variant="outline" onClick={props.onCancel}>
            {t("sample.gadgets.cancel")}
          </Button>
          <Button type="submit" disabled={change.pending || gadgetId === ""}>
            {t("sample.gadgets.link.create")}
          </Button>
        </FormActions>
      </Stack>
    </form>
  );
}
