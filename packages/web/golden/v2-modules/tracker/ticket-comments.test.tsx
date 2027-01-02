// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Providers, fakeClient, stubDialogs } from "../../test-support.tsx";
import { TicketComments } from "./ticket-comments.tsx";
import { trackerMessages } from "./index.ts";

afterEach(cleanup);
stubDialogs();

const comment = {
  id: "c1",
  body: "Sample body",
  ticketId: "22222222-2222-4222-8222-222222222222",
  version: "v1",
  createdAt: "2026-11-26T10:00:00Z",
  updatedAt: "2026-11-26T10:00:00Z",
};
const list = (items: readonly unknown[]) => () => ({ items, nextCursor: null });
const answers = {
  "GET /api/v1/comments": list([comment]),
};

function section(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
  render(
    <Providers client={client} permissions={permissions} messages={trackerMessages.en}>
      <TicketComments ticketId="22222222-2222-4222-8222-222222222222" />
    </Providers>,
  );
}

describe("the comments of a ticket", () => {
  it("lists the comments whose ticket id is the open one", async () => {
    const { client, calls } = fakeClient(answers);
    section(client, ["Tracker.Comments.Read"]);
    expect(await screen.findByText("Sample body")).toBeTruthy();
    const read = calls.find((c) => c.method === "GET" && c.path === "/api/v1/comments")?.options as { filter: Record<string, string> };
    expect(read.filter).toEqual({ ticketId: "22222222-2222-4222-8222-222222222222" });
  });

  it("shows nothing to a person who may not read them", () => {
    const { client, calls } = fakeClient(answers);
    section(client, []);
    expect(screen.queryByRole("region")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("adds a comment to the open ticket", async () => {
    const { client, calls } = fakeClient({
      ...answers,
      "POST /api/v1/comments": () => comment,
    });
    section(client, ["Tracker.Comments.Read", "Tracker.Comments.Create"]);
    await screen.findByText("Sample body");
    fireEvent.change(await screen.findByLabelText(/^Body/, { selector: "input, select, textarea, button" }), { target: { value: "xxxxxx" } });
    fireEvent.click(screen.getByRole("button", { name: "New comment" }));
    await waitFor(() => {
      expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
    });
    const post = calls.find((c) => c.method === "POST")?.options as { body: Record<string, unknown>; headers: Record<string, string> };
    expect(post.body.ticketId).toBe("22222222-2222-4222-8222-222222222222");
    expect(post.headers["Idempotency-Key"]).toBeTruthy();
  });
});
