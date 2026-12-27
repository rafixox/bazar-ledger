import { useId, type ReactNode, type Ref } from "react";
import { AlertIcon } from "../ui/icons";

/** Error message directly under a field: icon plus plain words. */
export function FieldError({ id, message }: { id: string; message?: string | undefined }) {
  if (!message) return null;
  return (
    <span className="field-error" id={id} role="alert">
      <AlertIcon size={14} />
      <span>{message}</span>
    </span>
  );
}

/** Warning under a field. Distinct from an error: saving still works. */
export function FieldWarning({ id, message }: { id: string; message?: string | undefined }) {
  if (!message) return null;
  return (
    <span className="field-warning" id={id}>
      <AlertIcon size={14} />
      <span>{message}</span>
    </span>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  error?: string | undefined;
  warning?: string | undefined;
  help?: string;
  field?: string;
  required?: boolean;
  inputMode?: "decimal" | "tel" | "text";
  type?: "text" | "password";
  autoComplete?: string;
  autoFocus?: boolean | undefined;
  trailing?: ReactNode | undefined;
  inputRef?: Ref<HTMLInputElement> | undefined;
}

/**
 * One text field with the design-system label, error border, and
 * message under the field. No native required bubble: the form uses
 * noValidate and this message is the explanation.
 */
export function TextField({
  label,
  value,
  onChange,
  onBlur,
  error,
  warning,
  help,
  field,
  required = false,
  inputMode,
  type = "text",
  autoComplete,
  autoFocus,
  trailing,
  inputRef,
}: TextFieldProps) {
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const errorId = `${baseId}-error`;
  const warningId = `${baseId}-warning`;
  const helpId = `${baseId}-help`;
  const describedBy =
    [error ? errorId : null, warning ? warningId : null, help ? helpId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <label data-field={field} className={error ? "field-invalid" : undefined}>
      <span className="field-label-row">
        <span>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </span>
        {trailing}
      </span>
      <input
        ref={inputRef}
        value={value}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode}
        autoFocus={autoFocus}
        aria-required={required || undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
      />
      <FieldError id={errorId} message={error} />
      {!error && <FieldWarning id={warningId} message={warning} />}
      {help && (
        <small className="field-help" id={helpId}>
          {help}
        </small>
      )}
    </label>
  );
}
