import { useEffect, useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";

// What shows that the record is there to be read: its heading, or why it could not be loaded.
const landing = "h2, h3, [role='alert']";

// What opened each open record, by its wrapper: a record opened from inside another one is closed back to what opened that one, which is still there then.
const openers = new WeakMap<Element, Element | null>();

function openerNow(): Element | null {
  if (typeof document === "undefined") {
    return null;
  }
  const active = document.activeElement;
  const within = active?.closest("[data-opened-record]");
  return within ? (openers.get(within) ?? null) : active;
}

// A person who went on to type somewhere while the record was loading keeps the focus there.
function typing(element: Element | null): boolean {
  return element?.matches("input, textarea, select, [contenteditable='true']") === true;
}

/**
 * The open record of a list page. It opens under the list, which may be longer than the window, so once it can be read the page scrolls to it and its heading takes the focus: a sighted person sees it, and the keyboard and a
 * screen reader continue there. `ready` is false while the list still loads (it would push the record further down); a change of `reveal` shows the same record again (its name in the list was pressed again). Closing it
 * gives the focus back to what opened it.
 */
export function OpenedRecord(props: {
  readonly ready: boolean;
  readonly reveal: number;
  readonly children: ReactNode;
}): ReactNode {
  const { ready, reveal } = props;
  const wrapper = useRef<HTMLDivElement>(null);
  // Taken while rendering for the first time, before anything inside the record can take the focus.
  const opener = useRef<Element | null | undefined>(undefined);
  opener.current ??= openerNow();

  useLayoutEffect(() => {
    const node = wrapper.current;
    if (node !== null) {
      openers.set(node, opener.current ?? null);
    }
    return () => {
      const back = opener.current;
      // Only when the focus would be lost with the record; another record's name that was pressed keeps it.
      if (node?.contains(document.activeElement) !== true || !(back instanceof HTMLElement)) {
        return;
      }
      queueMicrotask(() => {
        // The record that replaced this one may have the focus already.
        const lost = document.activeElement === null || document.activeElement === document.body;
        if (lost && back.isConnected && back !== document.body) {
          back.focus();
        }
      });
    };
  }, []);

  useEffect(() => {
    const node = wrapper.current;
    if (!ready || node === null) {
      return undefined;
    }
    const show = (): boolean => {
      const target = node.querySelector<HTMLElement>(landing);
      if (target === null) {
        return false;
      }
      // A person who is typing is left where they are: neither the page nor the focus moves.
      if (typing(document.activeElement)) {
        return true;
      }
      // jsdom and old browsers have no scrolling.
      if ("scrollIntoView" in node) {
        node.scrollIntoView({ block: "start" });
      }
      if (!target.hasAttribute("tabindex")) {
        target.setAttribute("tabindex", "-1");
      }
      target.focus({ preventScroll: true });
      return true;
    };
    if (show()) {
      return undefined;
    }
    const observer = new MutationObserver(() => {
      if (show()) {
        observer.disconnect();
      }
    });
    observer.observe(node, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
    };
  }, [ready, reveal]);

  return (
    <div ref={wrapper} data-opened-record="">
      {props.children}
    </div>
  );
}
