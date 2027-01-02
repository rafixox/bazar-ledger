import { useState } from "react";
import type { BackupPreview } from "../api/client";
import { formatCount, formatMoney, localizeDigits, type Locale, type MessageKey } from "../i18n/messages";
import { Checkbox } from "../ui/Checkbox";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../date/dateFormat";
import { focusField } from "../validation/validation";
import { AlertIcon, ShieldIcon } from "../ui/icons";
import { useModalFocus } from "../ui/useModalFocus";
import { ActionButton } from "../ui/ActionButton";

/** Restore confirmation dialog (owner screenshot 2026-12-30): backup
 * file details open over the page, never expand inline and push the
 * login or Backup page down. Escape/backdrop cancel, Tab is trapped,
 * focus returns to the button that opened it, body scrolls inside
 * the dialog only. */
export function BackupRestoreDialog({ t, locale, dateFormat, timeFormat, title, preview, understood, onUnderstood, busy, onConfirm, onCancel, showCurrent = true }: {
  t: Record<MessageKey, string>; locale: Locale; dateFormat?: DateFormatPreference | undefined; timeFormat?: TimeFormatPreference | undefined; title: string; preview: BackupPreview;
  understood: boolean; onUnderstood: (value: boolean) => void; busy: boolean;
  onConfirm: () => void; onCancel: () => void; showCurrent?: boolean;
}) {
  const [confirmAttempted, setConfirmAttempted] = useState(false);
  const cardRef = useModalFocus<HTMLDivElement>(() => { if (!busy) onCancel(); });
  const filename = preview.path.split(/[\\/]/).pop() ?? preview.path;
  const summary = preview.summary;
  const current = preview.current_summary;
  const created = preview.created_at
    ? formatDisplayDateTime(preview.created_at, locale, dateFormat, timeFormat)
    : "-";
  const range = summary.first_business_date
    ? summary.first_business_date === summary.last_business_date
      ? formatDisplayDate(summary.first_business_date, locale, dateFormat)
      : `${formatDisplayDate(summary.first_business_date, locale, dateFormat)} – ${formatDisplayDate(summary.last_business_date, locale, dateFormat)}`
    : t.noBusinessData;
  const counts = [
    [t.farmers, summary.counts.farmers],
    [t.wholesalers, summary.counts.wholesalers],
    [t.items, summary.counts.items],
    [t.sales, summary.counts.sales],
    [t.farmerPayments, summary.counts.farmer_payments],
    [t.wholesalerReceipts, summary.counts.wholesaler_receipts],
    [t.photo, summary.counts.party_photos ?? 0],
    [t.drafts, summary.counts.sale_drafts ?? 0],
  ] as const;
  const money = [
    [t.turnoverAll, current.turnover, summary.turnover],
    [t.receivedAll, current.received, summary.received],
    [t.paidAll, current.paid, summary.paid],
    [t.farmerPayable, current.farmer_payable, summary.farmer_payable],
    [t.wholesalerOutstanding, current.wholesaler_outstanding, summary.wholesaler_outstanding],
  ] as const;
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
    <div className="modal-panel backup-dialog backup-preview" role="dialog" aria-modal="true" aria-label={title} ref={cardRef}>
      <div className="backup-preview-head">
        <span className="backup-preview-icon" aria-hidden="true"><ShieldIcon size={20} /></span>
        <div>
          <h3>{title}</h3>
          <p className="backup-filename" title={preview.path}>{filename}</p>
        </div>
      </div>
      <div className="backup-dialog-body">
      <dl className="backup-meta">
        <div><dt>{t.created}</dt><dd>{created}</dd></div>
        <div><dt>{t.appVersion}</dt><dd>{preview.app_version ? localizeDigits(preview.app_version) : "-"}</dd></div>
        <div><dt>{t.schema}</dt><dd>{formatCount(preview.schema_version)}</dd></div>
        <div><dt>{t.dataRange}</dt><dd>{range}</dd></div>
        {preview.store_name && <div><dt>{t.storeInBackup}</dt><dd>{preview.store_name}</dd></div>}
      </dl>
      {preview.has_login && <p className="hint" role="note">{t.loginChangesWarning}</p>}
      <section aria-label={t.recordsInBackup}>
        <h4>{t.recordsInBackup}</h4>
        <dl className="backup-counts">
          {counts.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{formatCount(value)}</dd></div>
          ))}
        </dl>
        {preview.duplicate_party_groups > 0 && (
          <p className="hint">{t.duplicateGroupsInBackup}: {formatCount(preview.duplicate_party_groups)}</p>
        )}
      </section>
      <section aria-label={t.moneySummary}>
        <h4>{t.moneySummary}</h4>
        <div className="backup-money-wrap">
          <table className="backup-money">
            <thead><tr><th scope="col"></th>{showCurrent && <th scope="col">{t.currentData}</th>}<th scope="col">{t.afterImport}</th></tr></thead>
            <tbody>
              {money.map(([label, before, after]) => (
                <tr key={label}><th scope="row">{label}</th>{showCurrent && <td>{formatMoney(before)}</td>}<td><strong>{formatMoney(after)}</strong></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="replace-warning" role="alert">
        <AlertIcon size={20} />
        <div>
          <strong>{t.replaceWarningTitle}</strong>
          <ol>
            <li>{t.replaceWarningStep1}</li>
            <li>{t.replaceWarningStep2}</li>
          </ol>
        </div>
      </div>
      </div>
      <div className="confirm-row">
        <Checkbox label={t.importUnderstand} checked={understood} field="confirm" error={confirmAttempted && !understood ? t.valConfirmImport : undefined} onChange={onUnderstood} />
      </div>
      <div className="action-row dialog-actions">
        <button type="button" className="ghost" disabled={busy} onClick={onCancel}>{t.cancel}</button>
        <ActionButton
          type="button"
          className="primary danger-solid"
          disabled={busy}
          onClick={() => {
            if (!understood) {
              setConfirmAttempted(true);
              requestAnimationFrame(() => focusField(cardRef.current, "confirm"));
              return;
            }
            onConfirm();
          }}
        >
          {t.restoreThisBackup}
        </ActionButton>
      </div>
    </div>
    </div>
  );
}
/** Backwards-compatible name; this is a dialog, not an inline card. */
export const BackupPreviewCard = BackupRestoreDialog;
