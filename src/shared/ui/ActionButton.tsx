import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
} from "react";
import { messages, numberLocale } from "../i18n/messages";

export type ActionResult = "success" | "failure";

const EVENT_NAME = "bazar-action-result";
let lastActionId = "";
let lastActionAt = 0;

/**
 * Report the outcome of the last major action. The shared
 * ActionButton that started it shows a brief check/Done or
 * shake/Try again state, then returns to its exact label. This
 * never delays the save itself; it only paints the result.
 */
export function reportActionResult(result: ActionResult): void {
  window.dispatchEvent(new CustomEvent<ActionResult>(EVENT_NAME, { detail: result }));
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  feedback?: boolean;
  successLabel?: string;
  failureLabel?: string;
}

/**
 * Shared root for major action buttons (Save sale, Save draft,
 * Save payment, dialog primaries, destructive confirms, backup,
 * update, sign in). Keyboard submit through a form counts too.
 * Screen readers get the result from the snackbar status/alert and
 * from the temporary button label; reduced motion removes the
 * shake/pop while keeping the label and tint.
 */
export function ActionButton({
  feedback = true,
  successLabel,
  failureLabel,
  className = "",
  children,
  disabled,
  onClickCapture,
  ...props
}: Props) {
  const id = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [state, setState] = useState<"idle" | ActionResult>("idle");
  const t = messages(numberLocale());
  const doneLabel = successLabel ?? t.actionDone;
  const retryLabel = failureLabel ?? t.actionFailed;

  const childLabel = typeof children === "string" ? children : "";
  useEffect(() => {
    setState("idle");
  }, [childLabel, feedback]);
  useEffect(() => {
    if (!feedback) return;
    const button = buttonRef.current;
    const form = button?.closest("form");
    const markFromForm = () => {
      if (button && !button.disabled && button.type === "submit") {
        lastActionId = id;
        lastActionAt = Date.now();
      }
    };
    form?.addEventListener("submit", markFromForm, true);
    const onResult = (event: Event) => {
      if (lastActionId !== id || Date.now() - lastActionAt > 30000) return;
      lastActionId = "";
      const result = (event as CustomEvent<ActionResult>).detail;
      setState(result);
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setState("idle"), 1500);
    };
    window.addEventListener(EVENT_NAME, onResult);
    return () => {
      form?.removeEventListener("submit", markFromForm, true);
      window.removeEventListener(EVENT_NAME, onResult);
      window.clearTimeout(timerRef.current);
    };
  }, [feedback, id]);

  function mark(event: MouseEvent<HTMLButtonElement>) {
    if (feedback && !disabled) {
      lastActionId = id;
      lastActionAt = Date.now();
      setState("idle");
    }
    onClickCapture?.(event);
  }

  const feedbackLabel = feedback && state === "success" ? doneLabel : state === "failure" ? retryLabel : undefined;
  return (
    <button
      {...props}
      ref={buttonRef}
      disabled={disabled}
      className={`${className} action-button${feedback && state !== "idle" ? ` action-${state}` : ""}`.trim()}
      data-action-state={feedback ? state : "idle"}
      aria-label={feedbackLabel ?? props["aria-label"]}
      onClickCapture={mark}
    >
      {feedback && state === "success" ? (
        <>
          <span className="action-feedback-icon" aria-hidden="true">✓</span>
          {doneLabel}
        </>
      ) : feedback && state === "failure" ? (
        <>
          <span className="action-feedback-icon" aria-hidden="true">!</span>
          {retryLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}
