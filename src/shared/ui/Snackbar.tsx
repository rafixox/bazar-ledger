import { useEffect, useRef, useState } from "react";
import { XIcon } from "./icons";

export type SnackbarKind = "success" | "error" | "info";

export interface SnackbarAction {
  label: string;
  run: () => void;
}

export interface SnackbarNotice {
  id: number;
  text: string;
  kind: SnackbarKind;
  action?: SnackbarAction | SnackbarAction[] | undefined;
}

function SnackbarItem({
  notice,
  dismissLabel,
  onDismiss,
}: {
  notice: SnackbarNotice;
  dismissLabel: string;
  onDismiss: (id: number) => void;
}) {
  const [paused, setPaused] = useState(false);
  const actions = notice.action
    ? Array.isArray(notice.action)
      ? notice.action
      : [notice.action]
    : [];
  const remainingRef = useRef(
    notice.kind === "error" ? 12000 : actions.length > 0 ? 15000 : 6000,
  );
  const startedRef = useRef(Date.now());

  useEffect(() => {
    if (paused) {
      remainingRef.current = Math.max(
        1000,
        remainingRef.current - (Date.now() - startedRef.current),
      );
      return;
    }
    startedRef.current = Date.now();
    const timer = window.setTimeout(() => onDismiss(notice.id), remainingRef.current);
    return () => window.clearTimeout(timer);
  }, [notice.id, onDismiss, paused]);

  return (
    <div
      className={`snackbar snackbar-${notice.kind}${actions.length > 1 ? " snackbar-multi-action" : ""}`}
      role={notice.kind === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="snackbar-icon" aria-hidden="true">
        {notice.kind === "error" ? "!" : notice.kind === "info" ? "i" : "✓"}
      </span>
      <span className="snackbar-text">{notice.text}</span>
      {actions.length > 0 && (
        <span className="snackbar-actions">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="snackbar-action"
              onClick={() => {
                action.run();
                onDismiss(notice.id);
              }}
            >
              {action.label}
            </button>
          ))}
        </span>
      )}
      <button
        type="button"
        className="snackbar-close"
        aria-label={dismissLabel}
        title={dismissLabel}
        onClick={() => onDismiss(notice.id)}
      >
        <XIcon size={14} />
      </button>
    </div>
  );
}

/** Top-right stacked snackbars. Inline form errors stay inline as
 * .notice; only completed-action messages use this stack. */
export function SnackbarStack({
  notices,
  dismissLabel,
  onDismiss,
}: {
  notices: SnackbarNotice[];
  dismissLabel: string;
  onDismiss: (id: number) => void;
}) {
  if (notices.length === 0) return null;
  return (
    <div className="snackbar-stack" aria-live="polite">
      {notices.map((notice) => (
        <SnackbarItem
          key={notice.id}
          notice={notice}
          dismissLabel={dismissLabel}
          onDismiss={onDismiss}
        />
      ))}
    </div>
  );
}
