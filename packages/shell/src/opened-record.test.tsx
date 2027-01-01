// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { OpenedRecord } from "./opened-record.tsx";

afterEach(cleanup);

function Page(): ReactNode {
  const [selected, setSelected] = useState<string>();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSelected("a");
        }}
      >
        open
      </button>
      {selected === undefined ? null : (
        <OpenedRecord key={selected} ready reveal={0}>
          <h2>Record {selected}</h2>
          <button
            type="button"
            onClick={() => {
              setSelected("b");
            }}
          >
            other
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(undefined);
            }}
          >
            close
          </button>
        </OpenedRecord>
      )}
    </>
  );
}

function press(name: string): Promise<void> {
  const button = screen.getByRole("button", { name });
  button.focus();
  return act(async () => {
    fireEvent.click(button);
    await Promise.resolve();
  });
}

describe("the open record", () => {
  it("gives the focus back to what opened the first one, after a record was opened from inside it", async () => {
    render(<Page />);
    await press("open");
    await press("other");
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Record b" }));
    await press("close");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "open" }));
  });
});
