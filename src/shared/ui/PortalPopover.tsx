import {
  useLayoutEffect,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

interface Props {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  className?: string;
  role?: string;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  listRef?: RefObject<HTMLUListElement | null>;
  asList?: boolean;
  children: ReactNode;
}

/**
 * Dropdown/calendar/time popovers render in a portal at the top layer
 * (above dialogs), fixed to the trigger. They are never clipped by a
 * dialog, panel, or drawer overflow, flip above the trigger when
 * space below is tight, cap their height with internal scrolling (no
 * visible scrollbar, standing rule), and follow the trigger on
 * window resize and scroll.
 */
export function PortalPopover({
  open,
  anchorRef,
  className = "",
  role,
  id,
  ariaLabel,
  ariaLabelledBy,
  listRef,
  asList = false,
  children,
}: Props) {
  const [style, setStyle] = useState<CSSProperties | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    const place = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) return;
      const gap = 4;
      const margin = 8;
      const below = window.innerHeight - rect.bottom - gap - margin;
      const above = rect.top - gap - margin;
      const flipUp = below < 240 && above > below;
      const maxHeight = Math.max(120, Math.min(340, flipUp ? above : below));
      const width = Math.max(rect.width, 220);
      const left = Math.min(
        Math.max(margin, rect.left),
        Math.max(margin, window.innerWidth - width - margin),
      );
      setStyle({
        position: "fixed",
        left,
        width,
        maxHeight,
        ...(flipUp
          ? { bottom: window.innerHeight - rect.top + gap }
          : { top: rect.bottom + gap }),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, anchorRef]);

  if (!open) return null;
  const common = {
    className: `picker-popover portal-popover ${className}`.trim(),
    style: style ?? { position: "fixed", left: 8, top: 8, visibility: "hidden" },
    role,
    id,
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    "data-bazar-popover": "true",
  };
  return createPortal(
    asList ? (
      <ul {...common} ref={listRef}>
        {children}
      </ul>
    ) : (
      <div {...common}>{children}</div>
    ),
    document.body,
  );
}

/** True when a pointer event landed inside a portaled popover. */
export function insidePortalPopover(event: MouseEvent): boolean {
  const target = event.target as Element | null;
  return Boolean(target?.closest?.("[data-bazar-popover]"));
}
