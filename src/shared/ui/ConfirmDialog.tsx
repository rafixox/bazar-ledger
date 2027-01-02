import { useEffect, useRef } from "react";
import type { MessageKey } from "../i18n/messages";
import { useModalFocus } from "./useModalFocus";
import { ActionButton } from "./ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/** One confirmation for a destructive action. The safe choice
 * (Cancel) gets focus first; Escape and backdrop cancel; the confirm
 * button says exactly what will happen, never OK or Yes. */
export function ConfirmDialog({ t, title, body, confirmLabel, busy = false, onCancel, onConfirm }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const panelRef = useModalFocus<HTMLDivElement>(() => {
    if (!busy) onCancel();
  });

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [busy, onCancel]);

  return (
    <div
      className="modal-backdrop confirm-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="modal-panel confirm-panel"
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        aria-describedby="confirm-dialog-body"
      >
        <h3>{title}</h3>
        <p id="confirm-dialog-body">{body}</p>
        <div className="action-row dialog-actions">
          <button ref={cancelRef} type="button" className="ghost" disabled={busy} onClick={onCancel}>
            {t.cancel}
          </button>
          <ActionButton type="button" className="primary danger-solid" disabled={busy} onClick={onConfirm}>
            {confirmLabel}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}

export function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, value),
    template,
  );
}
