import { describe, expect, it, vi } from "vitest";
import { byIds, readNames, takesIds } from "./names.ts";

const ids = (count: number): string[] => Array.from({ length: count }, (_, index) => `id-${String(index)}`);
const signal = (): AbortSignal => new AbortController().signal;

describe("readNames", () => {
  it("reads many names in calls of 50, each id once", async () => {
    const calls: (readonly string[])[] = [];
    const names = await readNames(
      {
        one: () => Promise.reject(new Error("not used")),
        many: (part) => {
          calls.push(part);
          return Promise.resolve(new Map(part.map((id) => [id, `Name of ${id}`])));
        },
      },
      [...ids(120), ...ids(120)],
      signal(),
    );
    expect(calls.map((part) => part.length)).toEqual([50, 50, 20]);
    expect(names.size).toBe(120);
    expect(names.get("id-119")).toBe("Name of id-119");
  });

  it("reads one by one without `many`, at most 200 and at most four at a time", async () => {
    let running = 0;
    let most = 0;
    const one = vi.fn(async (id: string) => {
      running += 1;
      most = Math.max(most, running);
      await Promise.resolve();
      running -= 1;
      return id.toUpperCase();
    });
    const names = await readNames({ one }, ids(250), signal());
    expect(one).toHaveBeenCalledTimes(200);
    expect(most).toBe(4);
    expect(names.size).toBe(200);
    expect(names.has("id-249")).toBe(false);
  });

  it("leaves out a name that cannot be read and reads the others", async () => {
    const names = await readNames(
      { one: (id) => (id === "id-1" ? Promise.reject(new Error("403")) : Promise.resolve(id)) },
      ids(3),
      signal(),
    );
    expect([...names.keys()]).toEqual(["id-0", "id-2"]);
  });

  it("stops when it is cancelled", async () => {
    const controller = new AbortController();
    const one = vi.fn(() => {
      controller.abort();
      return Promise.resolve("x");
    });
    await expect(readNames({ one }, ids(50), controller.signal)).rejects.toThrow();
    expect(one.mock.calls.length).toBeLessThanOrEqual(4);
  });
});

it("asks by id only where the list declares it", () => {
  expect(takesIds({ filterable: ["customerId"] })).toBe(false);
  expect(takesIds({ filterable: ["id", "customerId"] })).toBe(true);
  expect(byIds(["a", "b"])).toEqual({ filter: { id: ["a", "b"] } });
});
