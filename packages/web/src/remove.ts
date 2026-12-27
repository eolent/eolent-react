// The snippets of the remove action of the generated screens: each is placed where its marker line is in screens/page.tsx.txt
// and test.tsx.txt, and only for an entity with a delete operation. The same text as the .NET command line's.

export const removePermission = `
/**
 * The permission that shows the Remove button: the one that gates the DELETE operation of the backend (@Module@.@Plural@.@DeletePermission@). Change it only when the application means the screen and the operation
 * to differ (the operation open to a person for its own rows, the button for whoever moderates), and say so here.
 */
const removePermission = "@Module@.@Plural@.@DeletePermission@";`;

export const removeTests = `
  it("removes @aentity@ after a question, with the version that was read, and offers the button only to a person who may", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/@plural@": list([@entity@]),
      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,
      "DELETE /api/v1/@plural@/{@idParam@}": () => undefined,
    });
    page(client, ["@Module@.@Plural@.Read", "@Module@.@Plural@.@DeletePermission@"]);
    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove @entityword@" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    const removal = calls.find((c) => c.method === "DELETE")?.options as { path: Record<string, string>; headers: Record<string, string> };
    expect(removal.path).toEqual({ @idParam@: "r1" });
    expect(removal.headers["If-Match"]).toBe('"v1"');
  });

  it("shows no Remove button to a person without the permission", async () => {
    const { client } = fakeClient({
      "GET /api/v1/@plural@": list([@entity@]),
      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,
    });
    page(client, readAndCreate);
    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));
    expect(await screen.findByRole("heading", { level: 2, name: "@DisplayValue@" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
  });`;

/** The imports the tests of a soft-deleted entity need; `ApiError` only where the create test has not imported it already. */
export const softTestImports = (create: boolean): string =>
  (create ? "" : 'import { ApiError } from "@eolent/api-client";\n') +
  'import { ToastProvider } from "@eolent/shell";';

/** The tests of the screens of a soft-deleted entity (hub ADR 0039): Undo, the Deleted view and the notice of a deleted record. */
export const softTests = `
  function softPage(client: ReturnType<typeof fakeClient>["client"], permissions: readonly string[]) {
    render(
      <Providers client={client} permissions={permissions} messages={@modulekey@Messages.en}>
        <ToastProvider>
          <@Entity@Page />
        </ToastProvider>
      </Providers>,
    );
  }
  const deleted@Entity@ = { ...@entity@, deletedAt: "2026-11-27T10:00:00Z", deletedBy: "22222222-2222-4222-8222-222222222222" };
  const listOf = (options: Record<string, unknown> | undefined) => ({
    items: (options?.filter as { deleted?: string } | undefined)?.deleted === "true" ? [deleted@Entity@] : [@entity@],
    nextCursor: null,
  });
  const restoreCall = { method: "POST", path: "/api/v1/@plural@/{@idParam@}/actions/restore" };
  const called = (calls: readonly { method: string; path: string }[], call: { method: string; path: string }) =>
    calls.some((c) => c.method === call.method && c.path === call.path);

  it("offers Undo after a removal to a person who may restore, asks nothing first, and Undo restores the record", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/@plural@": listOf,
      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,
      "DELETE /api/v1/@plural@/{@idParam@}": () => undefined,
      "POST /api/v1/@plural@/{@idParam@}/actions/restore": () => @entity@,
    });
    softPage(client, ["@Module@.@Plural@.Read", "@Module@.@Plural@.@DeletePermission@", "@Module@.@Plural@.Restore"]);
    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(called(calls, restoreCall)).toBe(true);
    });
    const restore = calls.find((c) => c.method === "POST")?.options as { path: Record<string, string> };
    expect(restore.path).toEqual({ @idParam@: "r1" });
    expect(calls.some((c) => c.method === "DELETE")).toBe(true);
  });

  it("asks first and offers no Undo and no Deleted view to a person who may not restore or purge", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/@plural@": listOf,
      "GET /api/v1/@plural@/{@idParam@}": () => @entity@,
      "DELETE /api/v1/@plural@/{@idParam@}": () => undefined,
    });
    softPage(client, ["@Module@.@Plural@.Read", "@Module@.@Plural@.@DeletePermission@"]);
    expect(screen.queryByRole("button", { name: "Deleted" })).toBeNull();
    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Remove @entityword@" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE")).toBe(true);
    });
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
  });

  it("shows the Deleted view to a person who may restore or purge, with Restore and Purge on its rows", async () => {
    const { client, calls } = fakeClient({
      "GET /api/v1/@plural@": listOf,
      "POST /api/v1/@plural@/{@idParam@}/actions/restore": () => @entity@,
      "POST /api/v1/@plural@/{@idParam@}/actions/purge": () => undefined,
    });
    softPage(client, ["@Module@.@Plural@.Read", "@Module@.@Plural@.Restore", "@Module@.@Plural@.Purge"]);
    expect(await screen.findByRole("link", { name: "@DisplayValue@" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Deleted" }));
    fireEvent.click(await screen.findByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(called(calls, restoreCall)).toBe(true);
    });
    expect(calls.some((c) => (c.options?.filter as { deleted?: string } | undefined)?.deleted === "true")).toBe(true);
    fireEvent.click(await screen.findByRole("button", { name: "Purge" }));
    expect(called(calls, { method: "POST", path: "/api/v1/@plural@/{@idParam@}/actions/purge" })).toBe(false);
    fireEvent.click(await screen.findByRole("button", { name: "Purge for good" }));
    await waitFor(() => {
      expect(called(calls, { method: "POST", path: "/api/v1/@plural@/{@idParam@}/actions/purge" })).toBe(true);
    });
  });

  it("shows a notice with Restore for a deleted record opened by its address, and the plain not found to anyone else", async () => {
    const notFound = new ApiError({
      type: "urn:eolent:error:Eolent.NotFound",
      title: "Not found",
      status: 404,
      code: "Eolent.NotFound",
      traceId: "t1",
    });
    const answers = {
      "GET /api/v1/@plural@": listOf,
      "GET /api/v1/@plural@/{@idParam@}": () => {
        throw notFound;
      },
      "POST /api/v1/@plural@/{@idParam@}/actions/restore": () => @entity@,
    };
    const first = fakeClient(answers);
    softPage(first.client, ["@Module@.@Plural@.Read", "@Module@.@Plural@.Restore"]);
    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));
    expect(await screen.findByText("This record was deleted")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    await waitFor(() => {
      expect(called(first.calls, restoreCall)).toBe(true);
    });
    cleanup();
    const second = fakeClient(answers);
    softPage(second.client, ["@Module@.@Plural@.Read"]);
    fireEvent.click(await screen.findByRole("link", { name: "@DisplayValue@" }));
    expect(await screen.findByText("Not found")).toBeTruthy();
    expect(screen.queryByText("This record was deleted")).toBeNull();
  });`;
