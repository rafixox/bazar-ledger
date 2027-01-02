import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon, PlusIcon, XIcon } from "./icons";
import { FieldError } from "../validation/Field";
import { useCloseOtherPopovers } from "./usePopover";
import { PortalPopover, insidePortalPopover } from "./PortalPopover";
import { PartyAvatar } from "../party/PartyAvatar";
import { ActionButton } from "./ActionButton";

export interface SelectOption {
  value: string;
  label: string;
  code?: string;
  detail?: string;
  detailTone?: "due" | "advance" | "settled";
  subtitle?: string;
  disabled?: boolean;
  avatar?: { partyId: string; name: string; hasPhoto: boolean };
}

export function optionDisplayLabel(option: SelectOption): string {
  return option.code ? `${option.code} ${option.label}` : option.label;
}

interface Props {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  emptyText?: string;
  noMatchText?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  clearable?: boolean;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  autoFocus?: boolean;
  clearLabel?: string;
  optionsLabel?: string;
  addLabel?: string;
  addText?: string;
  onAdd?: (name?: string) => void;
  /** Search text with no exact match offers an Add row for that name. */
  onCreate?: (name: string) => void;
  error?: string | undefined;
  hideLabel?: boolean;
  field?: string;
  onBlur?: () => void;
}

const BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Same shape as the Rust duplicate check: case, spacing, punctuation
 * and Bangla digits never make a name "different". */
export function normalizeOptionName(value: string): string {
  return value
    .replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function hasExactOption(options: SelectOption[], query: string): boolean {
  const needle = normalizeOptionName(query);
  if (!needle) return false;
  return options.some(
    (option) =>
      normalizeOptionName(option.label) === needle ||
      (option.code !== undefined && normalizeOptionName(option.code) === needle),
  );
}

export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const normalize = (value: string) =>
    value
      .replace(/[০-৯]/g, (digit) => String(BENGALI_DIGITS.indexOf(digit)))
      .replace(/,/g, "")
      .toLowerCase();
  const needle = normalize(query.trim());
  if (!needle) return options;
  return options.filter((option) =>
    normalize(
      `${option.code ?? ""} ${option.label} ${option.detail ?? ""} ${option.subtitle ?? ""}`,
    ).includes(needle),
  );
}

export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
  emptyText = "Nothing here yet.",
  noMatchText,
  emptyActionLabel,
  onEmptyAction,
  clearable = false,
  required = false,
  disabled = false,
  searchable = true,
  autoFocus = false,
  clearLabel = "Clear",
  optionsLabel = "options",
  addLabel,
  addText = "Add",
  onAdd,
  onCreate,
  error,
  hideLabel = false,
  field,
  onBlur,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const suppressInitialOpen = useRef(autoFocus);
  const restoreQuery = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const listboxId = `${baseId}-listbox`;
  const labelId = `${baseId}-label`;
  const errorId = `${baseId}-error`;

  useCloseOtherPopovers(baseId, open, () => {
    setOpen(false);
    setQuery("");
  });
  const selected = options.find((option) => option.value === value);
  const visible = useMemo(
    () => (open && searchable ? filterOptions(options, query) : options),
    [open, searchable, options, query],
  );

  const trimmedQuery = query.trim();
  const showCreate =
    searchable && Boolean(onCreate) && trimmedQuery.length > 0 && !hasExactOption(options, trimmedQuery);
  const createIndex = visible.length;
  const rowCount = visible.length + (showCreate ? 1 : 0);

  // A saved new entry replaces the search: drop the kept query so the
  // picker shows the selected name, not the old typed text.
  useEffect(() => {
    if (restoreQuery.current && value) {
      restoreQuery.current = false;
      setQuery("");
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node) && !insidePortalPopover(event)) {
        setOpen(false);
        setQuery("");
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      const option = listRef.current?.querySelector<HTMLElement>(
        `[data-index="${highlight}"]`,
      );
      if (option && typeof option.scrollIntoView === "function") {
        option.scrollIntoView({ block: "nearest" });
      }
    }
  }, [open, highlight]);

  function openList() {
    if (disabled) return;
    if (restoreQuery.current) {
      // Back from a cancelled add dialog: the typed search is still
      // here, with the Add row ready again.
      restoreQuery.current = false;
      const filtered = filterOptions(options, query);
      const first = filtered.findIndex((option) => !option.disabled);
      setHighlight(first >= 0 ? first : filtered.length);
      setOpen(true);
      return;
    }
    setQuery("");
    const index = options.findIndex((option) => option.value === value);
    setHighlight(index >= 0 ? index : 0);
    setOpen(true);
  }

  function createFromSearch() {
    if (!onCreate || !trimmedQuery) return;
    setOpen(false);
    restoreQuery.current = true;
    onCreate(trimmedQuery);
  }

  function choose(option: SelectOption | undefined) {
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    setQuery("");
    inputRef.current?.focus();
  }

  function move(delta: number) {
    if (rowCount === 0) return;
    let next = highlight;
    for (let step = 0; step < rowCount; step += 1) {
      next = (next + delta + rowCount) % rowCount;
      if (next === createIndex && showCreate) break;
      if (!visible[next]?.disabled) break;
    }
    setHighlight(next);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) openList();
      else move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openList();
      else move(-1);
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      const first = visible.findIndex((option) => !option.disabled);
      if (first >= 0) setHighlight(first);
      else if (showCreate) setHighlight(createIndex);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      if (showCreate) setHighlight(createIndex);
      else {
        for (let index = visible.length - 1; index >= 0; index -= 1) {
          if (!visible[index]?.disabled) {
            setHighlight(index);
            break;
          }
        }
      }
    } else if (event.key === "PageDown" && open) {
      event.preventDefault();
      let target = Math.min(rowCount - 1, highlight + 10);
      while (target < rowCount - 1 && visible[target]?.disabled) target += 1;
      while (target > highlight && visible[target]?.disabled) target -= 1;
      setHighlight(target);
    } else if (event.key === "PageUp" && open) {
      event.preventDefault();
      let target = Math.max(0, highlight - 10);
      while (target > 0 && visible[target]?.disabled) target -= 1;
      while (target < highlight && visible[target]?.disabled) target += 1;
      setHighlight(target);
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (showCreate && highlight === createIndex) createFromSearch();
      else choose(visible[highlight]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
      setQuery("");
    } else if (event.key === "Tab") {
      setOpen(false);
      setQuery("");
    } else if (!searchable && event.key.length === 1 && !event.metaKey && !event.ctrlKey) {
      const needle = event.key.toLowerCase();
      const start = open ? highlight + 1 : 0;
      const ordered = [...options.slice(start), ...options.slice(0, start)];
      const found = ordered.find((option) => optionDisplayLabel(option).toLowerCase().startsWith(needle));
      if (found) {
        if (!open) setOpen(true);
        setHighlight(options.indexOf(found));
      }
    }
  }

  return (
    <div className={error ? "field field-invalid" : "field"} data-field={field}>
      {!hideLabel && (<span className="field-label-row">
        <span className="field-label" id={labelId}>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </span>
        {selected?.detail && (
          <span className={`picker-detail ${selected.detailTone ?? ""}`} title={selected.detail}>
            {selected.detail}
          </span>
        )}
      </span>)}
      <div className="picker-row">
      <div className={open ? "picker open" : "picker"} ref={rootRef}>
        <input
          ref={inputRef}
          className="picker-input"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={open && rowCount > 0 && highlight < rowCount ? `${baseId}-option-${highlight}` : undefined}
          aria-labelledby={hideLabel ? undefined : labelId}
          aria-label={hideLabel ? label : undefined}
          aria-required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onBlur={onBlur}
          autoComplete="off"
          autoFocus={autoFocus}
          disabled={disabled}
          readOnly={!searchable}
          placeholder={open && searchable && selected ? optionDisplayLabel(selected) : (placeholder ?? label)}
          value={open && searchable ? query : (selected ? optionDisplayLabel(selected) : "")}
          onFocus={() => {
            // Open on focus only when empty (counter flow); tabbing past a
            // filled picker must not pop it open (audit 2026-12-28).
            if (suppressInitialOpen.current) {
              suppressInitialOpen.current = false;
              return;
            }
            if (!open && (!value || restoreQuery.current)) openList();
          }}
          onClick={() => {
            if (!open) openList();
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            const filtered = filterOptions(options, event.target.value);
            const first = filtered.findIndex((option) => !option.disabled);
            setHighlight(first >= 0 ? first : filtered.length);
          }}
          onKeyDown={onKeyDown}
        />
        {clearable && value && !disabled && (
          <button
            type="button"
            className="picker-clear"
            aria-label={`${clearLabel} ${label}`}
            title={`${clearLabel} ${label}`}
            tabIndex={-1}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onChange("");
              setQuery("");
              inputRef.current?.focus();
            }}
          >
            <XIcon size={13} />
          </button>
        )}
        <button
          type="button"
          className="picker-chevron"
          aria-label={`${label} ${optionsLabel}`}
          title={`${label} ${optionsLabel}`}
          aria-expanded={open}
          disabled={disabled}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (open ? setOpen(false) : openList())}
        >
          <ChevronDownIcon size={14} />
        </button>
        <PortalPopover open={open} anchorRef={rootRef} asList listRef={listRef} role="listbox" id={listboxId} ariaLabelledBy={labelId}>
            {visible.length === 0 && !showCreate && (
              <li className="picker-empty">
                <span>{options.length === 0 ? emptyText : (noMatchText ?? emptyText)}</span>
                {options.length === 0 && emptyActionLabel && onEmptyAction && (
                  <ActionButton feedback={false}
                    type="button"
                    className="primary picker-empty-action"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setOpen(false);
                      setQuery("");
                      onEmptyAction();
                    }}
                  >
                    {emptyActionLabel}
                  </ActionButton>
                )}
                {options.length > 0 && query && (
                  <button
                    type="button"
                    className="ghost picker-empty-action"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setQuery("")}
                  >
                    {clearLabel}
                  </button>
                )}
              </li>
            )}
            {visible.map((option, index) => (
              <li
                key={option.value || `empty-${index}`}
                id={`${baseId}-option-${index}`}
                data-index={index}
                role="option"
                aria-selected={option.value === value}
                aria-disabled={option.disabled || undefined}
                className={[
                  "picker-option",
                  index === highlight ? "highlighted" : "",
                  option.value === value ? "selected" : "",
                  option.disabled ? "disabled" : "",
                ].join(" ")}
                onMouseEnter={() => setHighlight(index)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(option);
                }}
              >
                <span className="picker-option-main">
                  {option.avatar && (
                    <PartyAvatar partyId={option.avatar.partyId} name={option.avatar.name} hasPhoto={option.avatar.hasPhoto} size={26} />
                  )}
                  {option.code && <span className="picker-option-code">{option.code}</span>}
                  <span className="picker-option-label" title={optionDisplayLabel(option)}>{option.label}</span>
                  {option.value === value && (
                    <span className="picker-check"><CheckIcon size={14} /></span>
                  )}
                </span>
                {(option.detail || option.subtitle) && (
                  <span className="picker-option-meta">
                    {option.detail && (
                      <span className={`picker-option-detail ${option.detailTone ?? ""}`}>{option.detail}</span>
                    )}
                    {option.subtitle && <span className="picker-option-subtitle">{option.subtitle}</span>}
                  </span>
                )}
              </li>
            ))}
            {showCreate && (
              <li
                id={`${baseId}-option-${createIndex}`}
                data-index={createIndex}
                role="option"
                aria-selected={false}
                className={[
                  "picker-option",
                  "picker-create",
                  highlight === createIndex ? "highlighted" : "",
                ].join(" ")}
                onMouseEnter={() => setHighlight(createIndex)}
                onMouseDown={(event) => {
                  event.preventDefault();
                  createFromSearch();
                }}
              >
                <span className="picker-option-main">
                  <PlusIcon size={14} />
                  <span className="picker-option-label">
                    {addLabel ?? addText} “{trimmedQuery}”
                  </span>
                </span>
              </li>
            )}
        </PortalPopover>
      </div>
      {addLabel && onAdd && (
        <button
          type="button"
          className="ghost picker-add"
          aria-label={addLabel}
          title={addLabel}
          disabled={disabled}
          onClick={() => {
            setOpen(false);
            if (trimmedQuery) restoreQuery.current = true;
            else setQuery("");
            onAdd(trimmedQuery || undefined);
          }}
        >
          <PlusIcon size={14} />
          <span>{addText}</span>
        </button>
      )}
      </div>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
