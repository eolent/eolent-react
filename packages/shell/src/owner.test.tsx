// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { I18nProvider } from "./i18n.tsx";
import { ListPage } from "./list-page.tsx";
import { OwnerScopeFilter, OwnerSelect, useOwnerScope } from "./owner.tsx";
import type { OwnerOption, OwnerScope } from "./owner.tsx";
import { createTranslator, shellMessagesCs } from "./translator.ts";
import { shellMessages } from "./translator.ts";

afterEach(cleanup);

const sales: OwnerOption = { id: "d1", name: "Sales" };
const departments: readonly OwnerOption[] = [sales, { id: "d2", name: "Support" }];

describe("the Mine and All choice", () => {
  it("shows the two choices, marks the chosen one and reports a change", () => {
    const onChange = vi.fn();
    render(<OwnerScopeFilter value="all" onChange={onChange} />);
    expect(screen.getByRole("group", { name: "Records" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "All" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Mine" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(onChange).toHaveBeenCalledWith("mine");
  });

  it("speaks Czech with the Czech texts", () => {
    const translator = createTranslator({ culture: "cs", messages: {}, fallback: shellMessagesCs });
    render(
      <I18nProvider translator={translator}>
        <OwnerScopeFilter value="mine" onChange={() => undefined} />
      </I18nProvider>,
    );
    expect(screen.getByRole("group", { name: "Záznamy" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Moje" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Všechny" })).toBeTruthy();
  });

  it("has the same keys in English and in Czech", () => {
    for (const key of ["shell.owner.scope", "shell.owner.all", "shell.owner.mine"]) {
      expect(shellMessages[key]).toBeTruthy();
      expect(shellMessagesCs[key]).toBeTruthy();
    }
  });

  it("keeps the scope as plain state outside a shell: all at first, then mine", () => {
    let seen: OwnerScope = "all";
    function Probe(): ReactNode {
      const [scope, setScope] = useOwnerScope();
      seen = scope;
      return (
        <OwnerScopeFilter
          value={scope}
          onChange={(next) => {
            setScope(next);
          }}
        />
      );
    }
    render(<Probe />);
    expect(seen).toBe("all");
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(seen).toBe("mine");
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(seen).toBe("all");
  });

  it("is a toolbar item of a list page that loads again when the scope changes", async () => {
    const loads: OwnerScope[] = [];
    function Page(): ReactNode {
      const [scope, setScope] = useOwnerScope();
      return (
        <ListPage
          title="Contracts"
          sortable={[] as const}
          filterable={[] as const}
          base="/contracts"
          deps={[scope]}
          load={() => {
            loads.push(scope);
            return Promise.resolve({
              items: scope === "mine" ? [{ id: "1", name: "Mine one" }] : [{ id: "2", name: "Other" }],
              nextCursor: null,
            });
          }}
          columns={[{ id: "name", header: "Name", cell: (row: { name: string }) => row.name }]}
          getRowId={(row: { id: string }) => row.id}
          empty={{ none: "No contracts" }}
          exportable={false}
          toolbar={<OwnerScopeFilter value={scope} onChange={setScope} />}
        />
      );
    }
    render(<Page />);
    expect(await screen.findByText("Other")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(await screen.findByText("Mine one")).toBeTruthy();
    expect(loads).toEqual(["all", "mine"]);
  });
});

describe("the department select", () => {
  const select = (props: Partial<Parameters<typeof OwnerSelect>[0]> = {}): ReactNode => (
    <OwnerSelect
      id="dep"
      label="Department"
      value=""
      onChange={() => undefined}
      options={departments}
      {...props}
    />
  );

  it("offers the departments it is given and reports the choice", () => {
    const onChange = vi.fn();
    render(select({ onChange, emptyLabel: "(none)" }));
    const box = screen.getByLabelText("Department");
    expect([...box.querySelectorAll("option")].map((o) => o.textContent)).toEqual([
      "(none)",
      "Sales",
      "Support",
    ]);
    fireEvent.change(box, { target: { value: "d2" } });
    expect(onChange).toHaveBeenCalledWith("d2");
  });

  it("is disabled while the options are read", () => {
    render(select({ options: null }));
    expect(screen.getByLabelText<HTMLSelectElement>(/Department/).disabled).toBe(true);
  });

  it("chooses the only department by itself when asked to, and never one of several", async () => {
    const only = vi.fn();
    const { unmount } = render(select({ onChange: only, options: [sales], pickOnly: true }));
    await waitFor(() => {
      expect(only).toHaveBeenCalledWith("d1");
    });
    unmount();
    const several = vi.fn();
    render(select({ onChange: several, pickOnly: true }));
    expect(several).not.toHaveBeenCalled();
    const already = vi.fn();
    render(select({ onChange: already, options: [sales], pickOnly: true, value: "d1" }));
    expect(already).not.toHaveBeenCalled();
  });

  it("keeps a department that is not among the options under its id and shows the error of the server", () => {
    render(select({ value: "gone", error: "Choose a department." }));
    const box = screen.getByLabelText<HTMLSelectElement>(/Department/);
    expect(box.value).toBe("gone");
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText("Choose a department.")).toBeTruthy();
  });
});
