import { useEffect, useRef } from "react";

/**
 * Shared modal focus behaviour (audit 2026-12-28): on open, remember the
 * element that had focus, move focus into the dialog, trap Tab inside it,
 * close on Escape, and restore focus on close. Attach the returned ref to
 * the dialog panel element.
 */
export function useModalFocus<T extends HTMLElement>(onClose: () => void, active = true) {
  const panelRef = useRef<T | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) {
      const first = panel.querySelector<HTMLElement>(
        "[autofocus], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])",
      );
      (first ?? panel).focus();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        // Only the topmost dialog closes; a chooser opened inside an
        // edit dialog must not close the edit dialog with it.
        const panels = document.querySelectorAll(".modal-panel");
        if (panels.length > 1 && panels[panels.length - 1] !== panelRef.current) return;
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) return;
      const first = focusable[0] as HTMLElement;
      const last = focusable[focusable.length - 1] as HTMLElement;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      const current = document.activeElement;
      if (
        previouslyFocused &&
        document.contains(previouslyFocused) &&
        (current === document.body || !document.contains(current) || (panel && panel.contains(current)))
      ) {
        previouslyFocused.focus();
      }
    };
  }, [active]);

  return panelRef;
}
