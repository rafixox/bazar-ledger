import { useEffect, useId, useMemo, useRef, useState } from "react";
import { CheckIcon, ChevronDownIcon, PlusIcon, XIcon } from "./icons";
import { FieldError } from "../validation/Field";
import { useCloseOtherPopovers } from "./usePopover";
import { PortalPopover, insidePortalPopover } from "./PortalPopover";
import { PartyAvatar } from "../party/PartyAvatar";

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
  onAdd?: () => void;
  error?: string | undefined;
  field?: string;
  onBlur?: () => void;
}

export function filterOptions(options: SelectOption[], query: string): SelectOption[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return options;
  return options.filter((option) =>
    `${option.code ?? ""} ${option.label} ${option.detail ?? ""} ${option.subtitle ?? ""}`.toLowerCase().includes(needle),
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
  error,
  field,
  onBlur,
}: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const suppressInitialOpen = useRef(autoFocus);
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
    setQuery("");
    const index = options.findIndex((option) => option.value === value);
    setHighlight(index >= 0 ? index : 0);
    setOpen(true);
  }

  function choose(option: SelectOption | undefined) {
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    setQuery("");
    inputRef.current?.focus();
  }

  function move(delta: number) {
    if (visible.length === 0) return;
    let next = highlight;
    for (let step = 0; step < visible.length; step += 1) {
      next = (next + delta + visible.length) % visible.length;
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
    } else if (event.key === "End" && open) {
      event.preventDefault();
      for (let index = visible.length - 1; index >= 0; index -= 1) {
        if (!visible[index]?.disabled) {
          setHighlight(index);
          break;
        }
      }
    } else if (event.key === "PageDown" && open) {
      event.preventDefault();
      let target = Math.min(visible.length - 1, highlight + 10);
      while (target < visible.length - 1 && visible[target]?.disabled) target += 1;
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
      choose(visible[highlight]);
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
      <span className="field-label-row">
        <span className="field-label" id={labelId}>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </span>
        {selected?.detail && (
          <span className={`picker-detail ${selected.detailTone ?? ""}`} title={selected.detail}>
            {selected.detail}
          </span>
        )}
      </span>
      <div className="picker-row">
      <div className={open ? "picker open" : "picker"} ref={rootRef}>
        <input
          ref={inputRef}
          className="picker-input"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={open && visible[highlight] ? `${baseId}-option-${highlight}` : undefined}
          aria-labelledby={labelId}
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
            if (suppressInitialOpen.current) {
              suppressInitialOpen.current = false;
              return;
            }
            if (!open) openList();
          }}
          onClick={() => {
            if (!open) openList();
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
            const filtered = filterOptions(options, event.target.value);
            const first = filtered.findIndex((option) => !option.disabled);
            setHighlight(first >= 0 ? first : 0);
          }}
          onKeyDown={onKeyDown}
        />
        {clearable && value && !disabled && (
          <button
            type="button"
            className="picker-clear"
            aria-label={`${clearLabel} ${label}`}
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
          aria-expanded={open}
          disabled={disabled}
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => (open ? setOpen(false) : openList())}
        >
          <ChevronDownIcon size={14} />
        </button>
        <PortalPopover open={open} anchorRef={rootRef} asList listRef={listRef} role="listbox" id={listboxId} ariaLabelledBy={labelId}>
            {visible.length === 0 && (
              <li className="picker-empty">
                <span>{options.length === 0 ? emptyText : (noMatchText ?? emptyText)}</span>
                {options.length === 0 && emptyActionLabel && onEmptyAction && (
                  <button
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
                  </button>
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
            setQuery("");
            onAdd();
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
