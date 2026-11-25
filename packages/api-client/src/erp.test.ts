import { describe, expect, it } from "vitest";
import { createErpClient } from "./erp.ts";
import { ifMatch } from "./index.ts";

// A fetch that records the request and answers with an empty list.
function fake(): {
  fetch: typeof fetch;
  seen: { url: string; method: string; headers: Headers; body: string | undefined }[];
} {
  const seen: { url: string; method: string; headers: Headers; body: string | undefined }[] = [];
  const fetchFake: typeof fetch = (input, init) => {
    seen.push({
      url: typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    return Promise.resolve(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  };
  return { fetch: fetchFake, seen };
}

describe("the client of the sales-invoicing host", () => {
  it("is typed by the host's description: the paths of Parties and Invoicing exist, the filters are theirs", async () => {
    const { fetch, seen } = fake();
    const client = createErpClient({ baseUrl: "http://api.test/", fetch, getToken: () => "t" });

    await client.get("/api/v1/companies", { filter: { status: "active" }, query: { limit: 5 } });
    await client.get("/api/v1/invoices", { query: { limit: 5 } });

    expect(seen[0]?.url).toBe("http://api.test/api/v1/companies?limit=5&filter[status]=active");
    expect(seen[1]?.url).toBe("http://api.test/api/v1/invoices?limit=5");
    expect(seen[0]?.headers.get("authorization")).toBe("Bearer t");
  });

  it("requires the If-Match of a change and the path parameters at compile time", async () => {
    const { fetch, seen } = fake();
    const client = createErpClient({ baseUrl: "http://api.test", fetch });

    await client.patch("/api/v1/companies/{companyId}", {
      path: { companyId: "c1" },
      body: { name: "New" },
      headers: { "If-Match": ifMatch({ version: "v1" }) },
    });
    expect(seen[0]?.headers.get("content-type")).toBe("application/merge-patch+json");
    expect(seen[0]?.headers.get("if-match")).toBe('"v1"');

    // @ts-expect-error a change of a versioned company needs If-Match
    await client.patch("/api/v1/companies/{companyId}", { path: { companyId: "c1" }, body: { name: "x" } });
    // @ts-expect-error a path that the host does not have
    await client.get("/api/v1/widgets");
  });
});
