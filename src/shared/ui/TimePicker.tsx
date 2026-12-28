import { useEffect, useId, useRef, useState } from "react";
import { useCloseOtherPopovers } from "./usePopover";
import { PortalPopover, insidePortalPopover } from "./PortalPopover";
import { ClockIcon } from "./icons";
import type { Locale } from "../i18n/messages";

export function parseTime(value: string): { hour: number; minute: number } {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return { hour: 9, minute: 0 };
  return {
    hour: Math.min(23, Math.max(0, Number(match[1]))),
    minute: Math.min(59, Math.max(0, Number(match[2]))),
  };
}

export function toTimeValue(hour24: number, minute: number): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(hour24)}:${pad(minute)}`;
}

export function formatTime(value: string, locale: Locale): string {
  const { hour, minute } = parseTime(value);
  const date = new Date(2024, 0, 1, hour, minute);
  return new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  disabled?: boolean;
}

export function TimePicker({ label, value, onChange, locale, disabled }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { hour, minute } = parseTime(value);
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const intlLocale = locale === "bn" ? "bn-BD" : "en-GB";
  const number = (part: number) =>
    new Intl.NumberFormat(intlLocale, { minimumIntegerDigits: 2, useGrouping: false }).format(part);
  const popoverId = useId();
  useCloseOtherPopovers(popoverId, open, () => setOpen(false));
  const minutes = Array.from(new Set([...Array.from({ length: 12 }, (_, i) => i * 5), minute])).sort(
    (a, b) => a - b,
  );

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node) && !insidePortalPopover(event)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    const frame = requestAnimationFrame(() => {
      document
        .querySelector<HTMLButtonElement>(".time-popover .time-option.selected")
        ?.focus();
    });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  function setParts(nextHour12: number, nextMinute: number, nextPeriod: string) {
    const base = nextHour12 % 12;
    onChange(toTimeValue(nextPeriod === "PM" ? base + 12 : base, nextMinute));
  }

  function column<T extends string | number>(
    name: string,
    items: T[],
    current: T,
    format: (item: T) => string,
    choose: (item: T) => void,
  ) {
    return (
      <div className="time-column">
        <span className="time-column-label">{name}</span>
        <ul role="group" aria-label={`${label} ${name}`} className="time-list">
          {items.map((item) => (
            <li key={String(item)}>
              <button
                type="button"
                aria-pressed={item === current}
                tabIndex={item === current ? 0 : -1}
                className={item === current ? "time-option selected" : "time-option"}
                onClick={() => choose(item)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    setOpen(false);
                    buttonRef.current?.focus();
                  }
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                    event.preventDefault();
                    const lists = Array.from(
                      event.currentTarget
                        .closest(".time-popover")
                        ?.querySelectorAll<HTMLUListElement>(".time-list") ?? [],
                    );
                    const list = event.currentTarget.closest(".time-list");
                    const index = lists.indexOf(list as HTMLUListElement);
                    const nextList =
                      lists[(index + (event.key === "ArrowRight" ? 1 : -1) + lists.length) % lists.length];
                    nextList
                      ?.querySelector<HTMLButtonElement>(".time-option.selected, .time-option")
                      ?.focus();
                  }
                  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                    event.preventDefault();
                    const buttons = Array.from(
                      event.currentTarget
                        .closest(".time-list")
                        ?.querySelectorAll<HTMLButtonElement>(".time-option") ?? [],
                    );
                    const index = buttons.indexOf(event.currentTarget);
                    const next =
                      buttons[
                        (index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) %
                          buttons.length
                      ];
                    next?.focus();
                  }
                }}
              >
                {format(item)}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="field">
      <span className="field-label">{label}</span>
      <div className="picker" ref={rootRef}>
        <button
          ref={buttonRef}
          type="button"
          className="picker-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${label}: ${formatTime(value, locale)}`}
          disabled={disabled}
          onClick={() => setOpen(!open)}
        >
          <span>{formatTime(value, locale)}</span>
          <ClockIcon size={15} />
        </button>
        <PortalPopover open={open} anchorRef={rootRef} className="time-popover" role="dialog" ariaLabel={label}>
            {column("Hour", Array.from({ length: 12 }, (_, i) => i + 1), hour12, number, (next) =>
              setParts(next, minute, period),
            )}
            {column("Minute", minutes, minute, number, (next) => setParts(hour12, next, period))}
            {column("AM/PM", ["AM", "PM"], period, (item) => item, (next) =>
              setParts(hour12, minute, next),
            )}
        </PortalPopover>
      </div>
    </div>
  );
}
