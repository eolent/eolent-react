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
