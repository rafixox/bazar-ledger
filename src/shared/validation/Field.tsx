import { useId, useState, type ReactNode, type Ref } from "react";
import { localizeDigits, messages, numberLocale } from "../i18n/messages";
import { sanitizeNumericInput, type NumericKind } from "./validation";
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
  /** Shared numeric behavior: sanitize, localize display digits, message under field. */
  numeric?: NumericKind;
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
  numeric,
  type = "text",
  autoComplete,
  autoFocus,
  trailing,
  inputRef,
}: TextFieldProps) {
  const [numericError, setNumericError] = useState<string | undefined>();
  const shownError = error ?? numericError;
  const displayValue = numeric ? localizeDigits(value) : value;
  const baseId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const errorId = `${baseId}-error`;
  const warningId = `${baseId}-warning`;
  const helpId = `${baseId}-help`;
  const describedBy =
    [shownError ? errorId : null, warning ? warningId : null, help ? helpId : null]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <label data-field={field} className={shownError ? "field-invalid" : undefined}>
      <span className="field-label-row">
        <span>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </span>
        {trailing}
      </span>
      <input
        ref={inputRef}
        value={displayValue}
        type={type}
        autoComplete={autoComplete}
        inputMode={inputMode ?? (numeric === "phone" ? "tel" : numeric ? "decimal" : undefined)}
        autoFocus={autoFocus}
        aria-required={required || undefined}
        aria-invalid={shownError ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          if (!numeric) {
            onChange(event.target.value);
            return;
          }
          const cleaned = sanitizeNumericInput(event.target.value, numeric);
          setNumericError(
            cleaned.error ? messages(numberLocale())[cleaned.error] : undefined,
          );
          onChange(cleaned.value);
        }}
        onBlur={onBlur}
      />
      <FieldError id={errorId} message={shownError} />
      {!shownError && <FieldWarning id={warningId} message={warning} />}
      {help && (
        <small className="field-help" id={helpId}>
          {help}
        </small>
      )}
    </label>
  );
}
