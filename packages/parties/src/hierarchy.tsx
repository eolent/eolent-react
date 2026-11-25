import { useState } from "react";
import type { ReactNode } from "react";
import { ProblemAlert, useCulture, useT } from "@eolent/shell";
import { useResource } from "@eolent/shell/data";
import { FormField, Input, Select, Spinner } from "@eolent/ui";
import { useClient } from "./client.tsx";
import { useRecordNames } from "./pickers.tsx";
import type { MembershipResponse } from "./types.ts";

interface Node {
  readonly membership: MembershipResponse;
  readonly depth: number;
}

/**
 * The reporting tree as a flat list in reading order: each membership under the one it reports to, deeper by one level. A membership whose manager is not in the answer (it left the company, or the
 * day shown does not contain it) starts a tree of its own; a chain that loops back (the backend refuses to make one) is cut where it would repeat.
 */
export function treeOf(items: readonly MembershipResponse[]): readonly Node[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const children = new Map<string, MembershipResponse[]>();
  const roots: MembershipResponse[] = [];
  for (const item of items) {
    const manager = item.reportsToMembershipId;
    if (manager !== null && manager !== item.id && byId.has(manager)) {
      children.set(manager, [...(children.get(manager) ?? []), item]);
    } else {
      roots.push(item);
    }
  }
  const nodes: Node[] = [];
  const seen = new Set<string>();
  const walk = (membership: MembershipResponse, depth: number): void => {
    if (seen.has(membership.id)) {
      return;
    }
    seen.add(membership.id);
    nodes.push({ membership, depth });
    for (const child of children.get(membership.id) ?? []) {
      walk(child, depth + 1);
    }
  };
  for (const root of roots) {
    walk(root, 0);
  }
  // What a loop left unreached is still shown, on the top level, instead of vanishing.
  for (const item of items) {
    walk(item, 0);
  }
  return nodes;
}

/** The tab of a company that shows who reports to whom, today, on a chosen day or over the whole history. The backend builds the list; the tab only indents it. */
export function Hierarchy(props: { readonly companyId: string }): ReactNode {
  const t = useT();
  const client = useClient();
  const [mode, setMode] = useState<"today" | "day" | "all">("today");
  const [day, setDay] = useState("");
  const asOf = mode === "all" ? "all" : mode === "day" ? day : undefined;
  // "On a day" with no day typed yet asks nothing (a request without the day would answer with today's tree under that label).
  const waiting = mode === "day" && day === "";
  const { result, reload } = useResource(
    async (signal) =>
      waiting
        ? { items: [] }
        : client.get("/api/v1/companies/{companyId}/hierarchy", {
            path: { companyId: props.companyId },
            query: asOf === undefined ? {} : { asOf },
            signal,
          }),
    [client, props.companyId, asOf, waiting],
  );
  const relationships = useResource(
    (signal) => client.get("/api/v1/relationship-names", { query: { includeDeactivated: true }, signal }),
    [client],
  );
  const items = result.state === "done" ? result.value.items : [];
  const person = useRecordNames(
    [],
    items.map((item) => item.personId),
  ).person;
  const language = useCulture().split("-")[0] ?? "en";
  const relationshipName = (id: string): string => {
    if (relationships.result.state !== "done") {
      return "";
    }
    const name = relationships.result.value.items.find((item) => item.id === id);
    return name === undefined ? "" : (name.texts[language] ?? name.texts.en ?? name.code);
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <FormField htmlFor="hierarchy-mode" label={t("parties.hierarchy.show")}>
          <Select
            id="hierarchy-mode"
            value={mode}
            onChange={(event) => {
              setMode(event.target.value as "today" | "day" | "all");
            }}
          >
            <option value="today">{t("parties.hierarchy.today")}</option>
            <option value="day">{t("parties.hierarchy.day")}</option>
            <option value="all">{t("parties.filter.history")}</option>
          </Select>
        </FormField>
        {mode === "day" ? (
          <FormField htmlFor="hierarchy-day" label={t("parties.hierarchy.dayLabel")}>
            <Input
              id="hierarchy-day"
              type="date"
              value={day}
              onChange={(event) => {
                setDay(event.target.value);
              }}
            />
          </FormField>
        ) : null}
      </div>
      {result.state === "loading" ? <Spinner label={t("shell.loading")} /> : null}
      {result.state === "failed" ? <ProblemAlert problem={result.problem} onRetry={reload} /> : null}
      {waiting ? <p className="text-sm text-muted-foreground">{t("parties.hierarchy.chooseDay")}</p> : null}
      {result.state === "done" && !waiting && items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("parties.hierarchy.empty")}</p>
      ) : null}
      {result.state === "done" && !waiting && items.length > 0 ? (
        <ul className="flex flex-col gap-1" aria-label={t("parties.tab.hierarchy")}>
          {treeOf(items).map(({ membership, depth }) => (
            <li
              key={membership.id}
              data-depth={depth}
              style={{ paddingLeft: `${String(depth * 1.5)}rem` }}
              className="text-sm"
            >
              <span className="font-medium">{person(membership.personId)}</span>
              {membership.position === null ? "" : `, ${membership.position}`}
              <span className="text-muted-foreground">
                {" "}
                · {relationshipName(membership.relationshipNameId)} · {membership.validFrom} –{" "}
                {membership.validTo ?? ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
