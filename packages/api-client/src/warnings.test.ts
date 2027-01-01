import { afterEach, describe, expect, it } from "vitest";
import { ApiError, createClient, setWarningHandler } from "./index.ts";
import type { Warning } from "./index.ts";

const problem = (errors: readonly object[]): Response =>
  new Response(
    JSON.stringify({
      type: "t",
      title: "Not valid",
      status: 400,
      code: "Eolent.Validation",
      traceId: "x",
      errors,
    }),
    { status: 400, headers: { "content-type": "application/problem+json" } },
  );

const done = (): Response => new Response(null, { status: 204 });

const warning = (confirm: string): object => ({ code: "Deals.Deal.NameExists", detail: "Taken.", confirm });

function fake(...answers: (() => Response)[]) {
  const seen: { method: string; headers: Headers; body: unknown }[] = [];
  const fetchFake: typeof fetch = (_input, init) => {
    seen.push({ method: init?.method ?? "GET", headers: new Headers(init?.headers), body: init?.body });
    return Promise.resolve((answers[seen.length - 1] ?? done)());
  };
  const client = createClient({ baseUrl: "https://api.example.com", fetch: fetchFake });
  return { client, fetchFake, seen };
}

let release: (() => void) | undefined;
afterEach(() => {
  release?.();
  release = undefined;
});

const create = (client: ReturnType<typeof createClient>) =>
  client.post("/api/v1/widgets", { body: { name: "gear" }, headers: { "Idempotency-Key": "first" } });

describe("warnings", () => {
  it("asks, and sends the same request again with the keys and another idempotency key", async () => {
    const asked: (readonly Warning[])[] = [];
    release = setWarningHandler((warnings) => {
      asked.push(warnings);
      return Promise.resolve(true);
    });
    const { client, seen } = fake(
      () => problem([warning("k1")]),
      // The facts changed meanwhile: asked again, and both keys are sent.
      () => problem([warning("k2")]),
    );
    await create(client);
    expect(asked.map((warnings) => warnings.map((w) => w.confirm))).toEqual([["k1"], ["k2"]]);
    expect(seen.map((s) => s.headers.get("eolent-confirm"))).toEqual([null, "k1", "k1, k2"]);
    expect(seen.map((s) => s.body)).toEqual([seen[0]?.body, seen[0]?.body, seen[0]?.body]);
    const keys = seen.map((s) => s.headers.get("idempotency-key"));
    expect(new Set(keys).size).toBe(3);
    expect(keys[0]).toBe("first");
  });

  it("confirms with the same key when the caller tries again with its own", async () => {
    release = setWarningHandler(() => Promise.resolve(true));
    const first = fake(() => problem([warning("k1")]));
    const again = fake(() => problem([warning("k1")]));
    await create(first.client);
    await create(again.client);
    const key = first.seen[1]?.headers.get("idempotency-key");
    expect(key).not.toBe("first");
    expect(again.seen[1]?.headers.get("idempotency-key")).toBe(key);
  });

  it("leaves the request refused when the person says no", async () => {
    release = setWarningHandler(() => Promise.resolve(false));
    const { client, seen } = fake(() => problem([warning("k1")]));
    const error = await create(client).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).declined).toBe(true);
    expect(seen).toHaveLength(1);
  });

  it("asks nothing when one item cannot be confirmed, or when nobody can ask", async () => {
    let asked = 0;
    release = setWarningHandler(() => {
      asked += 1;
      return Promise.resolve(true);
    });
    const mixed = fake(() => problem([warning("k1"), { code: "Deals.Deal.DiscountTooHigh" }]));
    await expect(create(mixed.client)).rejects.toBeInstanceOf(ApiError);
    release();
    const alone = fake(() => problem([warning("k1")]));
    const error = await create(alone.client).catch((e: unknown) => e);
    expect((error as ApiError).declined).toBe(false);
    expect([asked, mixed.seen.length, alone.seen.length]).toEqual([0, 1, 1]);
  });

  it("uses the handler of the client before the one that was set", async () => {
    release = setWarningHandler(() => Promise.reject(new Error("not this one")));
    const { fetchFake, seen } = fake(() => problem([warning("k1")]));
    const client = createClient({
      baseUrl: "https://api.example.com",
      fetch: fetchFake,
      confirmWarnings: () => Promise.resolve(true),
    });
    await create(client);
    expect(seen).toHaveLength(2);
  });
});
