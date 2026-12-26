import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n/messages";
import { XIcon } from "./icons";

interface Props {
  t: Record<MessageKey, string>;
  title: string;
  reasonLabel: string;
  amountLabel?: string;
  initialAmount?: string;
  referenceLabel?: string;
  initialReference?: string;
  busy: boolean;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: (values: { reason: string; amount: string; reference: string }) => void;
}

export function ReasonDialog({
  t,
  title,
  reasonLabel,
  amountLabel,
  initialAmount = "",
  referenceLabel,
  initialReference = "",
  busy,
  danger = false,
  onCancel,
  onConfirm,
}: Props) {
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState(initialAmount);
  const [reference, setReference] = useState(initialReference);
  const firstInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstInputRef.current?.focus();
    firstInputRef.current?.select();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, onCancel]);

  const valid =
    reason.trim().length > 0 && (!amountLabel || amount.trim().length > 0);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="panel-head">
          <h2>{title}</h2>
          <button
            type="button"
            className="ghost icon-action"
            aria-label={t.cancel}
            disabled={busy}
            onClick={onCancel}
          >
            <XIcon />
          </button>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (valid && !busy) onConfirm({ reason: reason.trim(), amount, reference });
          }}
        >
          {amountLabel && (
            <label>
              {amountLabel}
              <input
                ref={firstInputRef}
                required
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
          )}
          {referenceLabel && (
            <label>
              {referenceLabel}
              <input
                value={reference}
                onChange={(event) => setReference(event.target.value)}
              />
            </label>
          )}
          <label>
            {reasonLabel}
            <input
              ref={amountLabel ? undefined : firstInputRef}
              required
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
          <div className="action-row dialog-actions">
            <button
              className="ghost"
              type="button"
              disabled={busy}
              onClick={onCancel}
            >
              {t.cancel}
            </button>
            <button className={danger ? "primary danger-solid" : "primary"} type="submit" disabled={!valid || busy}>
              {t.confirm}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
