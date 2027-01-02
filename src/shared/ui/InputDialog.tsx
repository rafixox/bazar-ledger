import type { FormEvent, ReactNode, RefObject } from "react";
import type { MessageKey } from "../i18n/messages";
import { useModalFocus } from "./useModalFocus";
import { ActionButton } from "./ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  title: string;
  subtitle?: string | undefined;
  primaryLabel: string;
  busy?: boolean;
  className?: string;
  formRef?: RefObject<HTMLFormElement | null> | undefined;
  onCancel: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode;
}

/** Shared input dialog for short record forms opened from a page
 * (old due, record payment, join, expense, khajna payout). The page
 * behind does not move: title names the action, subtitle names the
 * party or recipient, Cancel sits beside the exact primary action,
 * Escape and backdrop cancel, Tab stays inside, and focus returns to
 * the button that opened it. Search, filters and the counter sale
 * form stay inline on their pages; only these pop-up records use it. */
export function InputDialog({
  t,
  title,
  subtitle,
  primaryLabel,
  busy = false,
  className,
  formRef,
  onCancel,
  onSubmit,
  children,
}: Props) {
  const panelRef = useModalFocus<HTMLFormElement>(() => {
    if (!busy) onCancel();
  });
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <form
        ref={(node) => {
          panelRef.current = node;
          if (formRef) formRef.current = node;
        }}
        className={`modal-panel input-dialog${className ? ` ${className}` : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        noValidate
        onSubmit={onSubmit}
      >
        <div className="input-dialog-head">
          <h3>{title}</h3>
          {subtitle ? <small>{subtitle}</small> : null}
        </div>
        <div className="input-dialog-body">{children}</div>
        <div className="action-row dialog-actions">
          <button type="button" className="ghost" disabled={busy} onClick={onCancel}>
            {t.cancel}
          </button>
          <ActionButton type="submit" className="primary" disabled={busy}>
            {primaryLabel}
          </ActionButton>
        </div>
      </form>
    </div>
  );
}
