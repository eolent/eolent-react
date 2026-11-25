// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EntityPicker } from "./forms.tsx";
import { useNamesById } from "./data.tsx";

afterEach(cleanup);

const all = [
  { id: "a", name: "Acme" },
  { id: "b", name: "Beta" },
];

describe("EntityPicker", () => {
  const setup = (value: string, search = vi.fn()) => {
    search.mockImplementation((query: string) =>
      Promise.resolve({
        options: all.filter((option) => option.name.toLowerCase().includes(query.toLowerCase())),
        more: query === "",
      }),
    );
    const read = vi.fn((id: string) => Promise.resolve({ id, name: id === "z" ? "Zeta" : id }));
    const onChange = vi.fn();
    render(
      <EntityPicker
        id="company"
        label="Company"
        searchLabel="Find a company"
        moreLabel="More companies exist"
        value={value}
        onChange={onChange}
        search={search}
        read={read}
        emptyLabel="Any"
      />,
    );
    return { search, read, onChange };
  };

  it("searches by what is typed and keeps the chosen record even when the search no longer finds it", async () => {
    const { search, onChange } = setup("z");
    await waitFor(() => {
      expect(within(screen.getByLabelText("Company")).getAllByRole("option").length).toBe(4);
    });
    expect(screen.getByText("More companies exist")).toBeTruthy();
    expect(screen.getByRole("option", { name: "Zeta" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Find a company"), { target: { value: "bet" } });
    await waitFor(() => {
      expect(search).toHaveBeenCalledWith("bet", expect.anything());
    });
    await waitFor(() => {
      expect(screen.queryByRole("option", { name: "Acme" })).toBeNull();
    });
    expect(screen.getByRole("option", { name: "Zeta" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Beta" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Company"), { target: { value: "b" } });
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("offers the empty choice with its own text", async () => {
    setup("");
    expect(await screen.findByRole("option", { name: "Any" })).toBeTruthy();
  });
});

describe("useNamesById", () => {
  it("names each id once and falls back to the id when a record cannot be read", async () => {
    const read = vi.fn((id: string) =>
      id === "x" ? Promise.reject(new Error("gone")) : Promise.resolve(`N-${id}`),
    );
    const { result } = renderHook(() => useNamesById(["b", "a", "b", "x"], read));
    await waitFor(() => {
      expect(result.current("a")).toBe("N-a");
    });
    expect(result.current("b")).toBe("N-b");
    expect(result.current("x")).toBe("x");
    expect(read).toHaveBeenCalledTimes(3);
  });
});

describe("useNamesById across a growing list", () => {
  it("reads only the ids it has not read yet", async () => {
    const read = vi.fn((id: string) => Promise.resolve(`N-${id}`));
    const { result, rerender } = renderHook(({ ids }) => useNamesById(ids, read), {
      initialProps: { ids: ["a", "b"] },
    });
    await waitFor(() => {
      expect(result.current("b")).toBe("N-b");
    });
    rerender({ ids: ["a", "b", "c"] });
    await waitFor(() => {
      expect(result.current("c")).toBe("N-c");
    });
    expect(read).toHaveBeenCalledTimes(3);
  });
});
