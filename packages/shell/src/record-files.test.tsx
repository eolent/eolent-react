// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ApiError } from "@eolent/api-client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { RecordFiles } from "./record-files.tsx";
import type { RecordFile, RecordFilesProps } from "./record-files.tsx";

beforeAll(() => {
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

afterEach(cleanup);

const file = (id: string, name: string, size = 2048): RecordFile => ({
  id,
  name,
  contentType: "text/plain",
  size,
  createdAt: "2026-12-17T10:00:00Z",
  createdByName: "Ada Lovelace",
});

const refusal = (status: number, code: string, title: string): ApiError =>
  new ApiError({ type: `urn:eolent:error:${code}`, title, status, code, traceId: "trace-1" });

function show(
  over: Partial<RecordFilesProps> = {},
  items: readonly RecordFile[] = [file("f1", "contract.pdf")],
) {
  const props: RecordFilesProps = {
    list: vi.fn(() => Promise.resolve({ items, nextCursor: null })),
    download: vi.fn(() => Promise.resolve({ blob: new Blob(["hello"]), name: "contract.pdf" })),
    ...over,
  };
  render(<RecordFiles {...props} />);
  return props;
}

const chooser = (): HTMLInputElement => screen.getByLabelText<HTMLInputElement>("Add files");

function choose(...files: File[]): void {
  fireEvent.change(chooser(), { target: { files } });
}

describe("the files of a record", () => {
  it("lists the files with their size, date and who added them, and says so when there are none", async () => {
    show();
    expect(await screen.findByRole("button", { name: "Download contract.pdf" })).toBeDefined();
    expect(screen.getByText("2 KB")).toBeDefined();
    expect(screen.getByText("Ada Lovelace")).toBeDefined();
    cleanup();

    show({}, []);
    expect(await screen.findByText("No files yet.")).toBeDefined();
  });

  it("shows no chooser and no Remove to a person who may only read", async () => {
    show();
    await screen.findByText("contract.pdf");
    expect(screen.queryByLabelText("Add files")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("downloads a file through the call and saves it under the name the backend gave", async () => {
    const created = vi.fn(() => "blob:x");
    URL.createObjectURL = created;
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    const props = show();

    fireEvent.click(await screen.findByRole("button", { name: "Download contract.pdf" }));

    await waitFor(() => {
      expect(created).toHaveBeenCalled();
    });
    expect(props.download).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
  });

  it("shows why a download failed", async () => {
    show({ download: () => Promise.reject(refusal(404, "Eolent.NotFound", "Not found")) });
    fireEvent.click(await screen.findByRole("button", { name: "Download contract.pdf" }));
    expect(await screen.findByText("Not found")).toBeDefined();
  });

  it("sends the chosen files one after the other with their progress, then lists again", async () => {
    let calls = 0;
    const reports: ((loaded: number, total: number) => void)[] = [];
    const finish: (() => void)[] = [];
    const upload = vi.fn(
      (_file: File, progress: (loaded: number, total: number) => void) =>
        new Promise<void>((resolve) => {
          calls += 1;
          reports.push(progress);
          finish.push(resolve);
        }),
    );
    const props = show({ upload });

    choose(new File(["a"], "a.txt"), new File(["b"], "b.txt"));

    await waitFor(() => {
      expect(calls).toBe(1);
    });
    act(() => {
      reports[0]?.(50, 100);
    });
    expect(await screen.findByText("Sending a.txt: 50 %")).toBeDefined();
    expect(calls).toBe(1);
    await act(async () => {
      finish[0]?.();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(calls).toBe(2);
    });
    await act(async () => {
      finish[1]?.();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(vi.mocked(props.list).mock.calls.length).toBeGreaterThan(1);
    });
    expect(screen.queryByText(/^Sending/)).toBeNull();
  });

  it("stops an upload that is cancelled and does not say it failed", async () => {
    let signal: AbortSignal | undefined;
    const upload = vi.fn(
      (_file: File, _progress: unknown, s: AbortSignal) =>
        new Promise<void>((_resolve, reject) => {
          signal = s;
          s.addEventListener("abort", () => {
            reject(new DOMException("cancelled", "AbortError"));
          });
        }),
    );
    show({ upload });

    choose(new File(["a"], "a.txt"));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() => {
      expect(screen.queryByText(/^Sending/)).toBeNull();
    });
    expect(signal?.aborted).toBe(true);
    expect(screen.queryByText("a.txt was not added")).toBeNull();
  });

  it("names the file that was refused and why, and goes on with the next one", async () => {
    const upload = vi.fn((f: File) =>
      f.name === "big.bin"
        ? Promise.reject(refusal(413, "Eolent.PayloadTooLarge", "The file is too large"))
        : Promise.resolve(),
    );
    show({ upload });

    choose(new File(["x"], "big.bin"), new File(["y"], "small.txt"));

    expect(await screen.findByText("big.bin was not added")).toBeDefined();
    expect(screen.getByText("The file is too large")).toBeDefined();
    await waitFor(() => {
      expect(upload).toHaveBeenCalledTimes(2);
    });
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("big.bin was not added")).toBeNull();
  });

  it("asks before it removes a file, removes it when confirmed and lists again", async () => {
    const remove = vi.fn(() => Promise.resolve());
    const props = show({ remove });

    fireEvent.click(await screen.findByRole("button", { name: "Remove contract.pdf" }));
    const dialog = await screen.findByRole("dialog");
    expect(remove).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));

    await waitFor(() => {
      expect(remove).toHaveBeenCalledOnce();
    });
    await waitFor(() => {
      expect(vi.mocked(props.list).mock.calls.length).toBeGreaterThan(1);
    });
  });

  it("removes nothing when the question is cancelled", async () => {
    const remove = vi.fn(() => Promise.resolve());
    show({ remove });

    fireEvent.click(await screen.findByRole("button", { name: "Remove contract.pdf" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));

    expect(remove).not.toHaveBeenCalled();
  });

  it("tells the page a file was added or removed", async () => {
    const onChanged = vi.fn();
    show({ upload: () => Promise.resolve(), onChanged });

    choose(new File(["a"], "a.txt"));

    await waitFor(() => {
      expect(onChanged).toHaveBeenCalledOnce();
    });
  });

  it("loads the next page of a long list", async () => {
    const list = vi.fn((cursor: string | undefined) =>
      Promise.resolve(
        cursor === undefined
          ? { items: [file("f1", "first.txt")], nextCursor: "c2" }
          : { items: [file("f2", "second.txt")], nextCursor: null },
      ),
    );
    show({ list });

    await screen.findByText("first.txt");
    fireEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText("second.txt")).toBeDefined();
  });
});

describe("the public address of a picture", () => {
  const picture: RecordFile = { ...file("p1", "shop.jpg"), contentType: "image/jpeg" };

  it("is offered for a picture only, and publishes after a question that says who will see it", async () => {
    const publish = vi.fn(() => Promise.resolve());
    show({ publish }, [picture, file("f1", "contract.pdf")]);

    fireEvent.click(await screen.findByRole("button", { name: "Publish shop.jpg" }));
    expect(screen.queryByRole("button", { name: "Publish contract.pdf" })).toBeNull();
    expect(publish).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/without signing in/)).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "Publish" }));

    await waitFor(() => {
      expect(publish).toHaveBeenCalledWith(picture);
    });
  });

  it("is no link where the address is not one of the web", async () => {
    show({}, [{ ...picture, publicUrl: "javascript:alert(1)" }]);
    expect(await screen.findByText("javascript:alert(1)")).toBeDefined();
    expect(screen.queryByRole("link", { name: "Public address of shop.jpg" })).toBeNull();
  });

  it("is shown to whoever sees the files, and taken back only where that is offered", async () => {
    const published = { ...picture, publicUrl: "/api/v1/public-images/abc" };
    show({}, [published]);
    const link = await screen.findByRole("link", { name: "Public address of shop.jpg" });
    expect(link.getAttribute("href")).toBe("/api/v1/public-images/abc");
    expect(screen.queryByRole("button", { name: /Take back/ })).toBeNull();
    cleanup();

    const unpublish = vi.fn(() => Promise.resolve());
    show({ unpublish }, [published]);
    fireEvent.click(await screen.findByRole("button", { name: "Take back the public address of shop.jpg" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(/may keep the picture/)).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "Take back" }));

    await waitFor(() => {
      expect(unpublish).toHaveBeenCalledWith(published);
    });
  });

  it("adds no column to a list with nothing published and no permission", async () => {
    show({}, [picture]);
    await screen.findByText("shop.jpg");
    expect(screen.queryByText("Public")).toBeNull();
  });
});
