import { useMemo } from "react";
import { useT } from "@eolent/shell";
import type { DataGridLabels, GridFilter } from "@eolent/ui";

/**
 * The labels of the grids of this module. The state filter of a company or a person has no "any": a list shows the active ones unless a
 * state is chosen, so the empty option of its select reads "Active" (see `statusFilter`).
 */
export function useGridLabels(any: "any" | "active" = "any"): DataGridLabels {
  const t = useT();
  return useMemo(
    () => ({
      filterBy: (header: string) => t("parties.grid.filterBy", { header }),
      from: (header: string) => t("parties.grid.from", { header }),
      to: (header: string) => t("parties.grid.to", { header }),
      any: t(any === "active" ? "parties.status.active" : "parties.grid.any"),
      columns: t("parties.grid.columns"),
      loading: t("shell.loading"),
    }),
    [t, any],
  );
}

/** The state filter of a company or a person: nothing chosen is the active ones (the API's `status` is always sent), and the other two choices are the deactivated and both. */
export function statusFilter(t: (key: string) => string): GridFilter {
  return {
    kind: "select",
    options: [
      { value: "deactivated", label: t("parties.status.deactivated") },
      { value: "active,deactivated", label: t("parties.status.all") },
    ],
  };
}
