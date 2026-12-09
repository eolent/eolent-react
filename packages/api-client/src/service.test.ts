import { describe, expect, it } from "vitest";
import { createClient, createServiceClient, ServiceError } from "./index.ts";

interface Seen {
  url: string;
  init: RequestInit | undefined;
}

function fake(answer: () => Response): { fetch: typeof fetch; seen: Seen[] } {
  const seen: Seen[] = [];
  const fetchFake: typeof fetch = (input, init) => {
    seen.push({
      url: typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      init,
    });
    return Promise.resolve(answer());
  };
  return { fetch: fetchFake, seen };
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("the Eolent client stays on its origin", () => {
  it("refuses a path that leaves an absolute base, before it reads the token", async () => {
    const { fetch, seen } = fake(() => json({}));
    let tokenRead = false;
    const client = createClient({
      baseUrl: "https://api.example.com",
      getToken: () => {
        tokenRead = true;
        return "t0ken";
      },
      fetch,
    });
    const get = client.get as unknown as (path: string) => Promise<unknown>;

    await expect(get("@other.example/steal")).rejects.toThrow(TypeError);
    await expect(get(".other.example/steal")).rejects.toThrow(TypeError);
    expect(seen).toHaveLength(0);
    expect(tokenRead).toBe(false);
  });

  it("refuses a protocol-relative path after a relative base", async () => {
    const { fetch, seen } = fake(() => json({}));
    const client = createClient({ baseUrl: "", getToken: () => "t0ken", fetch });
    const get = client.get as unknown as (path: string) => Promise<unknown>;

    await expect(get("//other.example/steal")).rejects.toThrow(TypeError);
    expect(seen).toHaveLength(0);
  });

  it("still sends a relative path after a relative base", async () => {
    const { fetch, seen } = fake(() => json({ items: [], nextCursor: null }));
    const client = createClient({ baseUrl: "", getToken: () => "t0ken", fetch });

    await client.get("/api/v1/widgets");

    expect(seen[0]?.url).toBe("/api/v1/widgets");
  });
});

describe("the service client", () => {
  it("sends its own token and headers, omits cookies, and returns the JSON body", async () => {
    const { fetch, seen } = fake(() => json({ suggestions: ["Main Street 1"] }));
    const service = createServiceClient({
      baseUrl: "https://maps.example.com/v1/",
      getToken: () => "service-token",
      headers: { "x-api-key": "browser-key" },
      fetch,
    });

    const result = await service.get<{ suggestions: string[] }>("/suggest", {
      query: { q: "Main St", limit: 5, skip: undefined },
    });

    expect(result.suggestions).toEqual(["Main Street 1"]);
    expect(seen[0]?.url).toBe("https://maps.example.com/v1/suggest?q=Main%20St&limit=5");
    const headers = new Headers(seen[0]?.init?.headers);
    expect(headers.get("authorization")).toBe("Bearer service-token");
    expect(headers.get("x-api-key")).toBe("browser-key");
    expect(seen[0]?.init?.credentials).toBe("omit");
  });

  it("sends a body as JSON", async () => {
    const { fetch, seen } = fake(() => new Response(null, { status: 204 }));
    const service = createServiceClient({ baseUrl: "https://files.example.com", fetch });

    const result = await service.post("/picks", { body: { id: "f1" } });

    expect(result).toBeUndefined();
    expect(seen[0]?.init?.body).toBe('{"id":"f1"}');
    expect(new Headers(seen[0]?.init?.headers).get("content-type")).toBe("application/json");
  });

  it("sends one Content-Type and one Authorization however the caller spells them", async () => {
    const { fetch, seen } = fake(() => new Response(null, { status: 204 }));
    const service = createServiceClient({
      baseUrl: "https://files.example.com",
      getToken: () => "t0ken",
      headers: { "Content-Type": "application/vnd.x+json", Authorization: "Basic abc" },
      fetch,
    });

    await service.post("/picks", { body: { id: "f1" } });

    const sent = seen[0]?.init?.headers as Record<string, string>;
    expect(Object.keys(sent).filter((n) => n.toLowerCase() === "content-type")).toEqual(["content-type"]);
    expect(sent["content-type"]).toBe("application/vnd.x+json");
    expect(Object.keys(sent).filter((n) => n.toLowerCase() === "authorization")).toEqual(["authorization"]);
    expect(sent.authorization).toBe("Bearer t0ken");
  });

  it("refuses a path that leaves the service's origin", async () => {
    const { fetch, seen } = fake(() => json({}));
    const service = createServiceClient({ baseUrl: "https://maps.example.com", fetch });

    await expect(service.get("@other.example/x")).rejects.toThrow(TypeError);
    expect(seen).toHaveLength(0);
  });

  it("throws a ServiceError with the start of the body for a failure or a body that is not JSON", async () => {
    const long = "x".repeat(500);
    const failing = createServiceClient({
      baseUrl: "https://maps.example.com",
      fetch: fake(() => new Response(long, { status: 503 })).fetch,
    });
    const notJson = createServiceClient({
      baseUrl: "https://maps.example.com",
      fetch: fake(() => new Response("<html>", { status: 200 })).fetch,
    });

    const error = await failing.get("/x").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ServiceError);
    expect((error as ServiceError).status).toBe(503);
    expect((error as ServiceError).body).toHaveLength(200);
    await expect(notJson.get("/x")).rejects.toBeInstanceOf(ServiceError);
  });

  it("passes a signal that the caller's signal and the timeout both cancel", async () => {
    const { fetch, seen } = fake(() => json({}));
    const service = createServiceClient({ baseUrl: "https://maps.example.com", fetch, timeoutMs: 50 });
    const controller = new AbortController();

    await service.get("/x", { signal: controller.signal });
    const signal = seen[0]?.init?.signal;
    expect(signal?.aborted).toBe(false);
    controller.abort();
    expect(signal?.aborted).toBe(true);

    await service.get("/y");
    const timed = seen[1]?.init?.signal;
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(timed?.aborted).toBe(true);
  });
});
