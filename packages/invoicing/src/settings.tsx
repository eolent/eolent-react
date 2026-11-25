import { useState } from "react";
import type { ReactNode } from "react";
import { Allowed, usePermission } from "@eolent/core/react";
import { ProblemAlert, useT } from "@eolent/shell";
import { useChange, useResource } from "@eolent/shell/data";
import { Fields } from "@eolent/shell/forms";
import type { Values } from "@eolent/shell/forms";
import { Button, Card, CardContent, CardHeader, CardTitle, FormField, Select, Spinner } from "@eolent/ui";
import { useClient } from "./client.tsx";

const manage = "Invoicing.Catalog.Manage";

/** The invoicing settings of a customer: the customer group that picks its price list, and the e-mail the invoices go to. A customer is a Parties company chosen from the list. */
export function CustomerSettingsPage(): ReactNode {
  const t = useT();
  const client = useClient();
  const [company, setCompany] = useState("");
  const companies = useResource(
    (signal) => client.get("/api/v1/companies", { query: { limit: 200 }, signal }),
    [client],
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("invoicing.settings.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {companies.result.state === "failed" ? (
          <ProblemAlert problem={companies.result.problem} onRetry={companies.reload} />
        ) : null}
        <FormField htmlFor="settings-company" label={t("invoicing.field.customer")}>
          <Select
            id="settings-company"
            value={company}
            onChange={(event) => {
              setCompany(event.target.value);
            }}
          >
            <option value="" />
            {companies.result.state === "done"
              ? companies.result.value.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))
              : null}
          </Select>
        </FormField>
        {company === "" ? null : <Settings key={company} companyId={company} />}
      </CardContent>
    </Card>
  );
}

function Settings(props: { readonly companyId: string }): ReactNode {
  const t = useT();
  const client = useClient();
  const change = useChange();
  const allowed = usePermission(manage);
  const groups = useResource((signal) => client.get("/api/v1/customer-groups", { signal }), [client]);
  const { result, reload } = useResource(
    (signal) =>
      client.get("/api/v1/customers/{customerCompanyId}/invoicing-settings", {
        path: { customerCompanyId: props.companyId },
        signal,
      }),
    [client, props.companyId],
  );
  const [edits, setEdits] = useState<Values>({});
  if (result.state === "loading") {
    return <Spinner label={t("shell.loading")} />;
  }
  if (result.state === "failed") {
    return <ProblemAlert problem={result.problem} onRetry={reload} />;
  }
  const original: Values = {
    customerGroupId: result.value.customerGroupId ?? "",
    invoicingEmail: result.value.invoicingEmail ?? "",
  };
  const values: Values = { ...original, ...edits };
  const options = [
    { value: "", label: "" },
    ...(groups.result.state === "done"
      ? groups.result.value.items.map((group) => ({ value: group.id, label: group.name }))
      : []),
  ];
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!allowed) {
          return;
        }
        void change
          .run(() =>
            client.put("/api/v1/customers/{customerCompanyId}/invoicing-settings", {
              path: { customerCompanyId: props.companyId },
              body: {
                customerGroupId:
                  (values.customerGroupId ?? "") === "" ? null : (values.customerGroupId ?? ""),
                invoicingEmail:
                  (values.invoicingEmail ?? "").trim() === "" ? null : (values.invoicingEmail ?? "").trim(),
              },
            }),
          )
          .then((saved) => {
            if (saved !== undefined) {
              setEdits({});
              reload();
            }
          });
      }}
    >
      <Fields
        prefix="settings"
        specs={[
          { name: "customerGroupId", label: t("invoicing.field.group"), type: "select", options },
          { name: "invoicingEmail", label: t("invoicing.field.invoicingEmail"), type: "email" },
        ]}
        values={values}
        errors={change.fields}
        disabled={change.pending || !allowed}
        onChange={(name, value) => {
          setEdits((previous) => ({ ...previous, [name]: value }));
        }}
      />
      {change.problem === undefined ? null : <ProblemAlert problem={change.problem} />}
      <Allowed permission={manage}>
        <div className="flex justify-end">
          <Button type="submit" disabled={change.pending || Object.keys(edits).length === 0}>
            {t("invoicing.save")}
          </Button>
        </div>
      </Allowed>
    </form>
  );
}
