import { useRef, useState } from "react";
import type { MessageKey } from "../i18n/messages";
import {
  firstErrorField,
  focusField,
  hasErrors,
  type FieldErrors,
} from "./validation";

/**
 * Touched/submitted tracking for one form. Errors are derived from the
 * current values on every render, so a fixed field clears its message
 * immediately. A message shows after the field was blurred or after a
 * save attempt. Save stays enabled and calls `attempt`, which reveals
 * every error and focuses the first invalid field.
 */
export function useValidation(order: string[]) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitted, setSubmitted] = useState(false);
  const formRef = useRef<HTMLFormElement | null>(null);

  function visible(
    errors: FieldErrors,
    t: Record<MessageKey, string>,
    field: string,
  ): string | undefined {
    const key = errors[field];
    if (!key) return undefined;
    return submitted || touched[field] ? t[key] : undefined;
  }

  function touch(field: string) {
    setTouched((current) =>
      current[field] ? current : { ...current, [field]: true },
    );
  }

  /** Returns true when the form may save. */
  function attempt(errors: FieldErrors): boolean {
    if (!hasErrors(errors)) return true;
    setSubmitted(true);
    const first = firstErrorField(errors, order);
    if (first) {
      // Wait for the messages to render, then move focus to the field.
      requestAnimationFrame(() => focusField(formRef.current, first));
    }
    return false;
  }

  function reset() {
    setTouched({});
    setSubmitted(false);
  }

  return { formRef, visible, touch, attempt, reset, submitted };
}
