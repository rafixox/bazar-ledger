import { useId } from "react";
import { FieldError } from "../validation/Field";

interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  indeterminate?: boolean;
  error?: string | undefined;
  field?: string;
}

export function Checkbox({ label, checked, onChange, disabled, indeterminate, error, field }: Props) {
  const errorId = `${useId().replace(/[^a-zA-Z0-9_-]/g, "")}-error`;
  return (
    <span className={error ? "checkbox-field field-invalid" : "checkbox-field"} data-field={field}>
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
      disabled={disabled}
      className="checkbox-row"
      onClick={() => onChange(!checked)}
    >
      <span className={checked || indeterminate ? "checkbox-box checked" : "checkbox-box"} aria-hidden="true">
        {indeterminate ? (
          <svg viewBox="0 0 12 12" width="11" height="11">
            <path d="M2.5 6h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : checked ? (
          <svg viewBox="0 0 12 12" width="11" height="11">
            <path d="M2 6.5l2.6 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : null}
      </span>
      <span>{label}</span>
    </button>
    <FieldError id={errorId} message={error} />
    </span>
  );
}
