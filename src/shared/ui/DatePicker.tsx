import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Locale } from "../i18n/messages";
import { formatDisplayDate, type DateFormatPreference } from "../date/dateFormat";
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from "./icons";
import { useCloseOtherPopovers } from "./usePopover";
import { PortalPopover, insidePortalPopover } from "./PortalPopover";
import { FieldError } from "../validation/Field";

export function parseIso(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== Number(match[1]) ||
    date.getMonth() !== Number(match[2]) - 1 ||
    date.getDate() !== Number(match[3])
  ) {
    return null;
  }
  return date;
}

export function toIso(date: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  const day = next.getDate();
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
  next.setDate(Math.min(day, lastDay));
  return next;
}

export function formatDate(
  value: string,
  locale: Locale,
  preference?: DateFormatPreference,
): string {
  return formatDisplayDate(value, locale, preference);
}

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  todayLabel: string;
  min?: string;
  max?: string;
  disabled?: boolean;
  previousMonthLabel?: string;
  nextMonthLabel?: string;
  previousYearLabel?: string;
  nextYearLabel?: string;
  error?: string | undefined;
  field?: string;
}

export function DatePicker({
  label,
  value,
  onChange,
  locale,
  dateFormat,
  todayLabel,
  min,
  max,
  disabled,
  previousMonthLabel = "Previous month",
  nextMonthLabel = "Next month",
  previousYearLabel = "Previous year",
  nextYearLabel = "Next year",
  error,
  field,
}: Props) {
  const [open, setOpen] = useState(false);
  const [jump, setJump] = useState(false);
  const selected = parseIso(value) ?? new Date();
  const [viewMonth, setViewMonth] = useState(() => new Date(selected.getFullYear(), selected.getMonth(), 1));
  const [focusDate, setFocusDate] = useState<Date>(selected);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const intlLocale = locale === "bn" ? "bn-BD" : "en-GB";
  const popoverId = useId();
  useCloseOtherPopovers(popoverId, open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node) && !insidePortalPopover(event)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open && !jump) {
      gridRef.current
        ?.querySelector<HTMLElement>(`[data-iso="${toIso(focusDate)}"]`)
        ?.focus();
    }
  }, [open, jump, focusDate, viewMonth]);

  const days = useMemo(() => {
    const first = new Date(viewMonth.getFullYear(), viewMonth.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = addDays(first, -mondayOffset);
    return Array.from({ length: 42 }, (_, index) => addDays(start, index));
  }, [viewMonth]);

  const weekdays = useMemo(() => {
    const monday = new Date(2024, 0, 1);
    return Array.from({ length: 7 }, (_, index) =>
      new Intl.DateTimeFormat(intlLocale, { weekday: "narrow" }).format(addDays(monday, index)),
    );
  }, [intlLocale]);

  const monthNames = useMemo(
    () =>
      Array.from({ length: 12 }, (_, index) =>
        new Intl.DateTimeFormat(intlLocale, { month: "short" }).format(new Date(2024, index, 1)),
      ),
    [intlLocale],
  );

  function isDisabled(date: Date): boolean {
    const iso = toIso(date);
    return Boolean((min && iso < min) || (max && iso > max));
  }

  function openPicker() {
    if (disabled) return;
    const current = parseIso(value) ?? new Date();
    setFocusDate(current);
    setViewMonth(new Date(current.getFullYear(), current.getMonth(), 1));
    setJump(false);
    setOpen(true);
  }

  function choose(date: Date) {
    if (isDisabled(date)) return;
    onChange(toIso(date));
    setOpen(false);
    buttonRef.current?.focus();
  }

  function moveFocus(date: Date) {
    setFocusDate(date);
    setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function onGridKeyDown(event: React.KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (event.key in moves) {
      event.preventDefault();
      moveFocus(addDays(focusDate, moves[event.key] ?? 0));
    } else if (event.key === "PageDown") {
      event.preventDefault();
      moveFocus(addMonths(focusDate, event.shiftKey ? 12 : 1));
    } else if (event.key === "PageUp") {
      event.preventDefault();
      moveFocus(addMonths(focusDate, event.shiftKey ? -12 : -1));
    } else if (event.key === "Home") {
      event.preventDefault();
      moveFocus(addDays(focusDate, -((focusDate.getDay() + 6) % 7)));
    } else if (event.key === "End") {
      event.preventDefault();
      moveFocus(addDays(focusDate, 6 - ((focusDate.getDay() + 6) % 7)));
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    }
  }

  const monthTitle = new Intl.DateTimeFormat(intlLocale, {
    month: "long",
    year: "numeric",
  }).format(viewMonth);
  const todayIso = toIso(new Date());

  const errorId = `${popoverId.replace(/[^a-zA-Z0-9_-]/g, "")}-error`;
  return (
    <div className={error ? "field field-invalid" : "field"} data-field={field}>
      <span className="field-label">{label}</span>
      <div className="picker" ref={rootRef}>
        <button
          ref={buttonRef}
          type="button"
          className="picker-button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${label}: ${formatDate(value, locale, dateFormat)}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openPicker())}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" && !open) {
              event.preventDefault();
              openPicker();
            }
          }}
        >
          <span>{formatDate(value, locale, dateFormat)}</span>
          <CalendarIcon size={15} />
        </button>
        <PortalPopover open={open} anchorRef={rootRef} className="calendar" role="dialog" ariaLabel={label}>
            <div className="calendar-head">
              <button
                type="button"
                className="ghost icon-button"
                aria-label={previousMonthLabel}
                title={previousMonthLabel}
                onClick={() => setViewMonth(addMonths(viewMonth, -1))}
              >
                <ChevronLeftIcon size={14} />
              </button>
              <button
                type="button"
                className="ghost calendar-title"
                aria-expanded={jump}
                onClick={() => setJump(!jump)}
              >
                {monthTitle}
              </button>
              <button
                type="button"
                className="ghost icon-button"
                aria-label={nextMonthLabel}
                title={nextMonthLabel}
                onClick={() => setViewMonth(addMonths(viewMonth, 1))}
              >
                <ChevronRightIcon size={14} />
              </button>
            </div>
            {jump ? (
              <div className="calendar-jump">
                <div className="calendar-year">
                  <button type="button" className="ghost icon-button" aria-label={previousYearLabel} title={previousYearLabel} onClick={() => setViewMonth(addMonths(viewMonth, -12))}><ChevronLeftIcon size={14} /></button>
                  <strong>
                    {new Intl.NumberFormat(intlLocale, { useGrouping: false }).format(viewMonth.getFullYear())}
                  </strong>
                  <button type="button" className="ghost icon-button" aria-label={nextYearLabel} title={nextYearLabel} onClick={() => setViewMonth(addMonths(viewMonth, 12))}><ChevronRightIcon size={14} /></button>
                </div>
                <div className="calendar-months">
                  {monthNames.map((name, index) => (
                    <button
                      key={name}
                      type="button"
                      className={index === viewMonth.getMonth() ? "month selected" : "month"}
                      onClick={() => {
                        setViewMonth(new Date(viewMonth.getFullYear(), index, 1));
                        setJump(false);
                      }}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="calendar-weekdays" aria-hidden="true">
                  {weekdays.map((day, index) => (
                    <span key={index}>{day}</span>
                  ))}
                </div>
                <div className="calendar-grid" ref={gridRef} onKeyDown={onGridKeyDown}>
                  {days.map((date) => {
                    const iso = toIso(date);
                    const outside = date.getMonth() !== viewMonth.getMonth();
                    return (
                      <button
                        key={iso}
                        type="button"
                        data-iso={iso}
                        tabIndex={iso === toIso(focusDate) ? 0 : -1}
                        disabled={isDisabled(date)}
                        aria-label={formatDate(iso, locale, dateFormat)}
                        aria-pressed={iso === value}
                        aria-current={iso === todayIso ? "date" : undefined}
                        className={[
                          "calendar-day",
                          outside ? "outside" : "",
                          iso === value ? "selected" : "",
                          iso === todayIso ? "today" : "",
                        ].join(" ")}
                        onClick={() => choose(date)}
                        onFocus={() => setFocusDate(date)}
                      >
                        {new Intl.NumberFormat(intlLocale).format(date.getDate())}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="calendar-foot">
              <button type="button" className="ghost" disabled={isDisabled(new Date())} onClick={() => choose(new Date())}>
                {todayLabel}
              </button>
            </div>
        </PortalPopover>
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
