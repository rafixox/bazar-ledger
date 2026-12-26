import { useEffect, useState, type RefObject } from "react";

const POPOVER_OPEN_EVENT = "bazar-popover-open";

/** Opening one popover closes every other popover. */
export function useCloseOtherPopovers(id: string, open: boolean, close: () => void) {
  useEffect(() => {
    if (open) {
      window.dispatchEvent(new CustomEvent(POPOVER_OPEN_EVENT, { detail: id }));
    }
  }, [id, open]);
  useEffect(() => {
    const onOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) close();
    };
    window.addEventListener(POPOVER_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(POPOVER_OPEN_EVENT, onOpen);
  }, [id, close]);
}

/** Flip the popover above the trigger when there is not enough room below. */
export function usePopoverFlip(open: boolean, rootRef: RefObject<HTMLElement | null>): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    if (!open) return;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom;
    setUp(below < 260 && rect.top > below);
  }, [open, rootRef]);
  return up;
}
