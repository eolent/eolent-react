// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { useAsk } from "./ask.tsx";

afterEach(cleanup);

beforeAll(() => {
  // jsdom has no showModal and close: the stubs set the `open` attribute like a browser and fire the close event.
  const proto = HTMLDialogElement.prototype as unknown as { showModal: () => void; close: () => void };
  proto.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

function Screen(props: { readonly action: () => void }): ReactNode {
  const [ask, asking] = useAsk();
  return (
    <div>
      <button
        onClick={() => {
          ask(
            {
              title: "Remove it?",
              detail: "This cannot be undone.",
              confirmLabel: "Remove",
              cancelLabel: "Keep",
              destructive: true,
            },
            props.action,
          );
        }}
      >
        Start
      </button>
      {asking}
    </div>
  );
}

describe("useAsk", () => {
  it("runs the action only after the question is confirmed", () => {
    const action = vi.fn();
    render(<Screen action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    const dialog = screen.getByRole("dialog", { name: "Remove it?" });
    expect(within(dialog).getByText("This cannot be undone.")).toBeTruthy();
    expect(action).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the question is cancelled", () => {
    const action = vi.fn();
    render(<Screen action={action} />);
    fireEvent.click(screen.getByRole("button", { name: "Start" }));
    fireEvent.click(
      within(screen.getByRole("dialog", { name: "Remove it?" })).getByRole("button", { name: "Keep" }),
    );
    expect(action).not.toHaveBeenCalled();
  });
});
