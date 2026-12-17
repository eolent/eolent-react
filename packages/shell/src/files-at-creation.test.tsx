// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ApiError } from "@eolent/api-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilesToAdd, useFilesAtCreation } from "./files-at-creation.tsx";
import { ToastProvider } from "./toast.tsx";

afterEach(cleanup);

function Form(props: {
  readonly add: (file: File, signal: AbortSignal) => Promise<unknown>;
  readonly done?: () => void;
}) {
  const at = useFilesAtCreation();
  return (
    <>
      <FilesToAdd files={at.files} onChange={at.setFiles} sending={at.sending} onCancel={at.cancel} />
      <button
        type="button"
        onClick={() => {
          void at.send(props.add).then(props.done);
        }}
      >
        Save
      </button>
    </>
  );
}

const chosen = (...files: File[]): void => {
  fireEvent.change(screen.getByLabelText<HTMLInputElement>("Add files"), { target: { files } });
};
const text = (name: string) => new File(["x"], name, { type: "text/plain" });

describe("files while a record is created", () => {
  it("keeps the chosen files, lets one be dropped, and sends the rest one after the other", async () => {
    const add = vi.fn<(file: File, signal: AbortSignal) => Promise<unknown>>(() => Promise.resolve({}));
    render(
      <ToastProvider>
        <Form add={add} />
      </ToastProvider>,
    );
    chosen(text("a.pdf"), text("b.pdf"));
    chosen(text("c.pdf"));
    expect(screen.getByText("c.pdf")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Do not add b.pdf" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Save" }));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(add).toHaveBeenCalledTimes(2);
    });
    expect(add.mock.calls.map(([file]) => file.name)).toEqual(["a.pdf", "c.pdf"]);
  });

  it("names the files that were refused, tries the others, and never fails the save", async () => {
    const done = vi.fn();
    const add = vi.fn<(file: File, signal: AbortSignal) => Promise<unknown>>((file) =>
      file.name === "big.zip"
        ? Promise.reject(
            new ApiError({
              type: "urn:eolent:error:Eolent.PayloadTooLarge",
              title: "Too large",
              status: 413,
              code: "Eolent.PayloadTooLarge",
              traceId: "t",
            }),
          )
        : Promise.resolve({}),
    );
    render(
      <ToastProvider>
        <Form add={add} done={done} />
      </ToastProvider>,
    );
    chosen(text("big.zip"), text("ok.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(done).toHaveBeenCalled();
    });
    expect(add).toHaveBeenCalledTimes(2);
    expect(await screen.findByText(/these files were not added: big\.zip/)).toBeDefined();
  });

  it("stops the file on its way and the rest when Cancel is pressed, and still names them", async () => {
    const seen: AbortSignal[] = [];
    const add = vi.fn<(file: File, signal: AbortSignal) => Promise<unknown>>(
      (_file, signal) =>
        new Promise((_resolve, reject) => {
          seen.push(signal);
          signal.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    );
    const done = vi.fn();
    render(
      <ToastProvider>
        <Form add={add} done={done} />
      </ToastProvider>,
    );
    chosen(text("one.pdf"), text("two.pdf"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(done).toHaveBeenCalled();
    });
    expect(add).toHaveBeenCalledTimes(1);
    expect(seen[0]?.aborted).toBe(true);
    expect(await screen.findByText(/these files were not added: one\.pdf, two\.pdf/)).toBeDefined();
  });

  it("says the form is gone when it closed while the files were on their way", async () => {
    let release: () => void = () => undefined;
    const add = vi.fn<(file: File, signal: AbortSignal) => Promise<unknown>>(
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve({});
          };
        }),
    );
    const answers: boolean[] = [];
    function Sender() {
      const at = useFilesAtCreation();
      return (
        <>
          <button
            type="button"
            onClick={() => {
              at.setFiles([text("late.pdf")]);
            }}
          >
            Pick
          </button>
          <button
            type="button"
            onClick={() => {
              void at.send(add).then((open) => answers.push(open));
            }}
          >
            Send
          </button>
        </>
      );
    }
    const view = render(
      <ToastProvider>
        <Sender />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Pick" }));
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(add).toHaveBeenCalledTimes(1);
    });
    view.unmount();
    release();
    await waitFor(() => {
      expect(answers).toEqual([false]);
    });
  });
});
