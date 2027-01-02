import { useEffect, useRef, useState } from "react";
import type { MessageKey } from "../i18n/messages";
import { XIcon } from "./icons";
import { useModalFocus } from "./useModalFocus";
import { TextField } from "../validation/Field";
import { useValidation } from "../validation/useValidation";
import {
  maxLength,
  positiveDecimal,
  requiredText,
  type FieldErrors,
} from "../validation/validation";
import { ActionButton } from "./ActionButton";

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
  confirmLabel?: string;
  body?: string;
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
  confirmLabel,
  body,
  onCancel,
  onConfirm,
}: Props) {
  const [reason, setReason] = useState("");
  const [amount, setAmount] = useState(initialAmount);
  const [reference, setReference] = useState(initialReference);
  const firstInputRef = useRef<HTMLInputElement>(null);
  const panelRef = useModalFocus<HTMLDivElement>(() => { if (!busy) onCancel(); });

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

  const validation = useValidation(["amount", "reference", "reason"]);
  const errors: FieldErrors = {
    amount: amountLabel
      ? positiveDecimal(amount, "valEnterAmount", "valAmountPositive")
      : undefined,
    reference: maxLength(reference, 200, "valTextTooLong"),
    reason: requiredText(reason, "valReasonRequired"),
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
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
            title={t.cancel}
            disabled={busy}
            onClick={onCancel}
          >
            <XIcon />
          </button>
        </div>
        {body && <p className="hint">{body}</p>}
        <form
          noValidate
          ref={validation.formRef}
          onSubmit={(event) => {
            event.preventDefault();
            if (!busy && validation.attempt(errors)) {
              onConfirm({ reason: reason.trim(), amount, reference });
            }
          }}
        >
          {amountLabel && (
            <TextField
              label={amountLabel}
              required
              inputMode="decimal" numeric="money"
              field="amount"
              error={validation.visible(errors, t, "amount")}
              inputRef={firstInputRef}
              value={amount}
              onBlur={() => validation.touch("amount")}
              onChange={setAmount}
            />
          )}
          {referenceLabel && (
            <TextField
              label={referenceLabel}
              field="reference"
              error={validation.visible(errors, t, "reference")}
              value={reference}
              onBlur={() => validation.touch("reference")}
              onChange={setReference}
            />
          )}
          <TextField
            label={reasonLabel}
            required
            field="reason"
            error={validation.visible(errors, t, "reason")}
            inputRef={amountLabel ? undefined : firstInputRef}
            value={reason}
            onBlur={() => validation.touch("reason")}
            onChange={setReason}
          />
          <div className="action-row dialog-actions">
            <button
              className="ghost"
              type="button"
              disabled={busy}
              onClick={onCancel}
            >
              {t.cancel}
            </button>
            <ActionButton className={danger ? "primary danger-solid" : "primary"} type="submit" disabled={busy}>
              {confirmLabel ?? t.confirm}
            </ActionButton>
          </div>
        </form>
      </div>
    </div>
  );
}
