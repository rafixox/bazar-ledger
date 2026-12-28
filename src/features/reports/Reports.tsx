import { useEffect, useRef, useState } from "react";
import {
  api,
  isDesktop,
  type AutoBackup,
  type BackupPreview,
  type Dashboard,
  type DayClose,
  type Diagnostics,
  type ItemActivity,
  type LedgerEntry,
  type Party,
  type PartyKind,
  type StoreProfile,
} from "../../shared/api/client";
import {
  errorText,
  formatCount,
  formatMoney,
  movementLabel,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { useBusy } from "../../shared/ui/useBusy";
import { Checkbox } from "../../shared/ui/Checkbox";
import { DatePicker } from "../../shared/ui/DatePicker";
import {
  formatBusinessDateTime,
  formatDisplayDate,
  formatDisplayDateTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../../shared/date/dateFormat";
import { dateRange, focusField } from "../../shared/validation/validation";
import { partyOption } from "../../shared/party/partyBalance";
import { AlertIcon, BookIcon, ChartIcon, CopyIcon, DownloadIcon, FileTextIcon, ShieldIcon, UploadIcon, WalletIcon } from "../../shared/ui/icons";
import { copyText, daySummaryText } from "../../shared/receipt/receiptText";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { EmptyState } from "../../shared/ui/Section";
import { PartyIdentity } from "../../shared/party/PartyAvatar";
import { Tabs, tabId, tabPanelId } from "../../shared/ui/Tabs";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  date: string;
  dashboard: Dashboard | null;
  diagnostics: Diagnostics | null;
  parties: Party[];
  refreshKey: number;
  onOpenProfile: (partyId: string) => void;
  onRecordMoney?: ((partyId: string, kind: PartyKind) => void) | undefined;
  store?: StoreProfile | null | undefined;
  onChanged: () => Promise<void>;
  onImported: () => void;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
}


export function BackupPreviewCard({ t, locale, dateFormat, timeFormat, title, preview, understood, onUnderstood, busy, onConfirm, onCancel }: {
  t: Record<MessageKey, string>; locale: Locale; dateFormat?: DateFormatPreference | undefined; timeFormat?: TimeFormatPreference | undefined; title: string; preview: BackupPreview;
  understood: boolean; onUnderstood: (value: boolean) => void; busy: boolean;
  onConfirm: () => void; onCancel: () => void;
}) {
  const [confirmAttempted, setConfirmAttempted] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const filename = preview.path.split(/[\\/]/).pop() ?? preview.path;
  const summary = preview.summary;
  const current = preview.current_summary;
  const created = preview.created_at
    ? formatDisplayDateTime(preview.created_at, locale, dateFormat, timeFormat)
    : "-";
  const range = summary.first_business_date
    ? summary.first_business_date === summary.last_business_date
      ? formatDisplayDate(summary.first_business_date, locale, dateFormat)
      : `${formatDisplayDate(summary.first_business_date, locale, dateFormat)} to ${formatDisplayDate(summary.last_business_date, locale, dateFormat)}`
    : t.noBusinessData;
  const counts = [
    [t.farmers, summary.counts.farmers],
    [t.wholesalers, summary.counts.wholesalers],
    [t.items, summary.counts.items],
    [t.sales, summary.counts.sales],
    [t.farmerPayments, summary.counts.farmer_payments],
    [t.wholesalerReceipts, summary.counts.wholesaler_receipts],
    [t.photo, summary.counts.party_photos ?? 0],
  ] as const;
  const money = [
    [t.turnoverAll, current.turnover, summary.turnover],
    [t.receivedAll, current.received, summary.received],
    [t.paidAll, current.paid, summary.paid],
    [t.farmerPayable, current.farmer_payable, summary.farmer_payable],
    [t.wholesalerOutstanding, current.wholesaler_outstanding, summary.wholesaler_outstanding],
  ] as const;
  return (
    <div className="preview-card backup-preview" role="group" aria-label={title} ref={cardRef}>
      <div className="backup-preview-head">
        <span className="backup-preview-icon" aria-hidden="true"><ShieldIcon size={20} /></span>
        <div>
          <h3>{title}</h3>
          <p className="backup-filename" title={preview.path}>{filename}</p>
        </div>
      </div>
      <dl className="backup-meta">
        <div><dt>{t.created}</dt><dd>{created}</dd></div>
        <div><dt>{t.appVersion}</dt><dd>{preview.app_version ?? "-"}</dd></div>
        <div><dt>{t.schema}</dt><dd>{preview.schema_version}</dd></div>
        <div><dt>{t.dataRange}</dt><dd>{range}</dd></div>
        {preview.store_name && <div><dt>{t.storeInBackup}</dt><dd>{preview.store_name}</dd></div>}
      </dl>
      {preview.has_login && <p className="hint" role="note">{t.loginChangesWarning}</p>}
      <section aria-label={t.recordsInBackup}>
        <h4>{t.recordsInBackup}</h4>
        <dl className="backup-counts">
          {counts.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        {preview.duplicate_party_groups > 0 && (
          <p className="hint">{t.duplicateGroupsInBackup}: {preview.duplicate_party_groups}</p>
        )}
      </section>
      <section aria-label={t.moneySummary}>
        <h4>{t.moneySummary}</h4>
        <div className="backup-money-wrap">
          <table className="backup-money">
            <thead><tr><th scope="col"></th><th scope="col">{t.currentData}</th><th scope="col">{t.afterImport}</th></tr></thead>
            <tbody>
              {money.map(([label, before, after]) => (
                <tr key={label}><th scope="row">{label}</th><td>{formatMoney(before)}</td><td><strong>{formatMoney(after)}</strong></td></tr>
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
      <div className="confirm-row">
        <Checkbox label={t.importUnderstand} checked={understood} field="confirm" error={confirmAttempted && !understood ? t.valConfirmImport : undefined} onChange={onUnderstood} />
      </div>
      <div className="action-row dialog-actions">
        <button className="ghost" onClick={onCancel}>{t.cancel}</button>
        <button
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
          {t.replaceData}
        </button>
      </div>
    </div>
  );
}

export function Reports({ t, locale, dateFormat, timeFormat, date, dashboard, diagnostics, parties, refreshKey, onOpenProfile, onRecordMoney, store, onChanged, onImported, notify }: Props) {
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [activity, setActivity] = useState<ItemActivity[]>([]);
  const [ledgerParty, setLedgerParty] = useState("");
  const [partyAttempted, setPartyAttempted] = useState(false);
  const partyRef = useRef<HTMLDivElement>(null);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [ledgerTotal, setLedgerTotal] = useState(0);
  const [ledgerPage, setLedgerPage] = useState(0);
  const [ledgerLoaded, setLedgerLoaded] = useState(false);
  const [activityPage, setActivityPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [importUnderstood, setImportUnderstood] = useState(false);
  const [autoBackups, setAutoBackups] = useState<AutoBackup[]>([]);
  const [autoPreview, setAutoPreview] = useState<BackupPreview | null>(null);
  const [autoUnderstood, setAutoUnderstood] = useState(false);
  const [tab, setTab] = useState<"closing" | "daily" | "party" | "backup" | "diagnostics">("closing");
  const [dayClose, setDayClose] = useState<DayClose | null>(null);
  const [dayCloseError, setDayCloseError] = useState(false);
  const [dueKind, setDueKind] = useState<"all" | PartyKind>("all");
  const [dueExpanded, setDueExpanded] = useState(false);
  const { busy, run: runBusy } = useBusy();

  useEffect(() => {
    if (!ledgerLoaded || !ledgerParty || !isDesktop()) return;
    let cancelled = false;
    api
      .partyLedgerPage(ledgerParty, pageSize, ledgerPage * pageSize)
      .then((result) => {
        if (cancelled) return;
        if (result.items.length === 0 && result.total > 0 && ledgerPage > 0) {
          setLedgerPage(clampPage(ledgerPage - 1, result.total, pageSize));
          return;
        }
        setLedger(result.items);
        setLedgerTotal(result.total);
      })
      .catch((error: unknown) => {
        if (!cancelled) notify(errorText(error, t), true);
      });
    return () => {
      cancelled = true;
    };
  }, [ledgerLoaded, ledgerParty, ledgerPage, pageSize, refreshKey, notify, t]);

  useEffect(() => {
    if (isDesktop()) {
      api.listAutoBackups().then(setAutoBackups).catch(() => setAutoBackups([]));
    }
  }, [diagnostics?.last_backup_at]);

  useEffect(() => {
    if (!isDesktop()) return;
    let cancelled = false;
    api
      .dayClose(date)
      .then((result) => {
        if (cancelled) return;
        setDayClose(result);
        setDayCloseError(false);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setDayCloseError(true);
        notify(errorText(error, t), true);
      });
    return () => {
      cancelled = true;
    };
  }, [date, refreshKey, notify, t]);


  async function refreshAutoBackups() {
    if (isDesktop()) {
      try {
        setAutoBackups(await api.listAutoBackups());
      } catch {
        setAutoBackups([]);
      }
    }
  }

  function clearLocalState() {
    setActivity([]);
    setLedger([]);
    setLedgerTotal(0);
    setLedgerLoaded(false);
    setLedgerParty("");
    setPreview(null);
    setImportUnderstood(false);
    setAutoPreview(null);
    setAutoUnderstood(false);
  }

  async function run(action: () => Promise<string | null>) {
    await runBusy(async () => {
      try {
        const message = await action();
        if (message) {
          notify(message);
          await onChanged();
          await refreshAutoBackups();
        }
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  const tabs = [
    { id: "closing" as const, label: t.dayClose, icon: <WalletIcon size={16} /> },
    { id: "daily" as const, label: t.dailyReport, icon: <ChartIcon size={16} /> },
    { id: "party" as const, label: t.partyLedger, icon: <BookIcon size={16} /> },
    { id: "backup" as const, label: t.backupRestore, icon: <ShieldIcon size={16} /> },
    { id: "diagnostics" as const, label: t.diagnostics, icon: <ShieldIcon size={16} /> },
  ];

  return (
    <section className="panel master-panel" aria-label={t.reports}>
      <Tabs
        ariaLabel={t.reports}
        active={tab}
        onChange={setTab}
        tabs={tabs.map((entry) => ({ id: entry.id, label: <>{entry.icon} {entry.label}</> }))}
      />

      {tab === "closing" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("closing")} aria-labelledby={tabId("closing")}>
        <div className="hint-group">
          <p className="hint">{t.dayCloseHelp}</p>
          <p className="hint">{t.dayCloseNote}</p>
        </div>
        {!dayClose && (
          <EmptyState
            compact
            icon={<WalletIcon size={18} />}
            title={t.dayClose}
            text={dayCloseError ? t.diagnosticsUnavailable : t.dayCloseHelp}
            actionLabel={dayCloseError ? t.retry : undefined}
            onAction={dayCloseError ? () => void onChanged() : undefined}
          />
        )}
        {dayClose && (
          <>
            <dl className="day-strip" aria-label={t.dayClose}>
              <div><dt>{t.turnoverAll}</dt><dd>{formatMoney(dayClose.turnover)}</dd><small>{formatCount(dayClose.sale_count)} {t.sales}</small></div>
              <div><dt>{t.recordedReceived}</dt><dd>{formatMoney(dayClose.received)}</dd><small>{formatCount(dayClose.wholesaler_receipt_count)} {t.wholesalerReceipts}</small></div>
              <div><dt>{t.recordedPaid}</dt><dd>{formatMoney(dayClose.paid)}</dd><small>{formatCount(dayClose.farmer_payment_count)} {t.farmerPayments}</small></div>
              <div><dt>{t.farmerPayable}</dt><dd>{formatMoney(dayClose.farmer_payable)}</dd><small>{formatCount(dayClose.due_follow_up.farmer_due_count)} {t.duePeople}</small></div>
              <div><dt>{t.wholesalerOutstanding}</dt><dd>{formatMoney(dayClose.wholesaler_outstanding)}</dd><small>{formatCount(dayClose.due_follow_up.wholesaler_due_count)} {t.duePeople}</small></div>
            </dl>
            <div className={`backup-line${dayClose.backup_status === "recent" ? "" : " backup-line-warn"}`} role="status">
              {dayClose.backup_status === "recent" ? <ShieldIcon size={16} /> : <AlertIcon size={16} />}
              <span>
                <strong>{dayClose.backup_status === "missing" ? t.backupMissing : dayClose.backup_status === "old" ? t.backupOld : t.backupToday}</strong>
                {dayClose.last_backup_at
                  ? ` ${t.lastBackup}: ${formatDisplayDateTime(dayClose.last_backup_at, locale, dateFormat, timeFormat)}${dayClose.backup_age_days !== null && dayClose.backup_age_days > 0 ? ` · ${formatCount(dayClose.backup_age_days)} ${t.daysOld}` : ""}`
                  : ""}
              </span>
              <button
                type="button"
                className={dayClose.backup_status === "recent" ? "ghost" : "primary"}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const result = await api.backupToFile();
                    return result ? `${t.backup}: ${result.path}` : null;
                  })
                }
              >
                <DownloadIcon size={14} /> {t.backupToFile}
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  void copyText(daySummaryText(dayClose, { t, locale, dateFormat, timeFormat, store })).then((ok) =>
                    notify(ok ? t.daySummaryCopied : t.copyFailed, !ok),
                  );
                }}
              >
                <CopyIcon size={14} /> {t.copyDaySummary}
              </button>
            </div>
            <section aria-label={t.dueFollowUp}>
              <h3>{t.dueFollowUp}</h3>
              <p className="hint">{t.dueFollowUpHelp}</p>
              <div className="due-equations">
                <p>
                  <span>{t.farmerPayable}</span> <strong>{formatMoney(dayClose.due_follow_up.farmer_due_total)}</strong>
                  <span aria-hidden="true"> − </span><span>{t.farmerAdvancePaid}</span> <strong>{formatMoney(dayClose.due_follow_up.farmer_advance_total)}</strong>
                  <span aria-hidden="true"> = </span><strong>{formatMoney(dayClose.farmer_payable)}</strong>
                </p>
                <p>
                  <span>{t.wholesalerOutstanding}</span> <strong>{formatMoney(dayClose.due_follow_up.wholesaler_due_total)}</strong>
                  <span aria-hidden="true"> − </span><span>{t.wholesalerAdvanceReceived}</span> <strong>{formatMoney(dayClose.due_follow_up.wholesaler_advance_total)}</strong>
                  <span aria-hidden="true"> = </span><strong>{formatMoney(dayClose.wholesaler_outstanding)}</strong>
                </p>
              </div>
              {dayClose.due_follow_up.entries.length === 0 ? (
                <EmptyState compact icon={<WalletIcon size={18} />} title={t.dueFollowUp} text={t.noDues} />
              ) : (
                <>
                <div className="due-toolbar">
                  <span className="hint">{formatCount(dayClose.due_follow_up.entries.filter((e) => dueKind === "all" || e.party_kind === dueKind).length)} {t.duePeople} · {t.oldestFirst}</span>
                  <span className="segmented" role="group" aria-label={t.dueFollowUp}>
                    {(["all", "farmer", "wholesaler"] as const).map((kind) => (
                      <button key={kind} type="button" aria-pressed={dueKind === kind} className={dueKind === kind ? "segmented-btn active" : "segmented-btn"} onClick={() => { setDueKind(kind); setDueExpanded(false); }}>
                        {kind === "all" ? t.allPeople : kind === "farmer" ? t.farmers : t.wholesalers}
                      </button>
                    ))}
                  </span>
                </div>
                <ul className="rows compact-rows due-list">
                  {dayClose.due_follow_up.entries
                    .filter((entry) => dueKind === "all" || entry.party_kind === dueKind)
                    .slice(0, dueExpanded ? undefined : 10)
                    .map((entry) => (
                    <li key={entry.party_id}>
                      <span className="due-party">
                        <PartyIdentity
                          partyId={entry.party_id}
                          name={entry.party_name}
                          code={entry.party_code}
                          hasPhoto={entry.has_photo}
                          meta={`${entry.party_kind === "farmer" ? t.farmer : t.wholesaler}${entry.active ? "" : ` · ${t.inactive}`}${entry.phone ? ` · ${entry.phone}` : ""} · ${t.oldestDue}: ${formatDisplayDate(entry.oldest_due_date, locale, dateFormat)}${entry.last_payment_date ? ` · ${entry.party_kind === "farmer" ? t.lastPayment : t.lastReceipt}: ${formatDisplayDate(entry.last_payment_date, locale, dateFormat)}` : ""}${entry.last_activity_date ? ` · ${t.lastActivity}: ${formatDisplayDate(entry.last_activity_date, locale, dateFormat)}` : ""}`}
                          title={`${entry.party_name} ${entry.party_code} · ${t.viewProfile}`}
                          onClick={() => onOpenProfile(entry.party_id)}
                        />
                      </span>
                      <span className={`age-chip${entry.age_days > 30 ? " age-chip-old" : ""}`}>{formatCount(entry.age_days)} {t.daysOld}</span>
                      <span className="row-end due-actions">
                        <strong>{formatMoney(entry.due_amount)}</strong>
                        <button
                          type="button"
                          className="ghost"
                          aria-label={`${entry.party_kind === "farmer" ? t.payFarmer : t.receiveWholesaler}: ${entry.party_name}, ${formatMoney(entry.due_amount)}`}
                          onClick={() => {
                            if (onRecordMoney) onRecordMoney(entry.party_id, entry.party_kind);
                            else onOpenProfile(entry.party_id);
                          }}
                        >
                          {entry.party_kind === "farmer" ? t.payFarmer : t.receiveWholesaler}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                {dayClose.due_follow_up.entries.filter((e) => dueKind === "all" || e.party_kind === dueKind).length > 10 && (
                  <button type="button" className="ghost due-more" aria-expanded={dueExpanded} onClick={() => setDueExpanded((v) => !v)}>
                    {dueExpanded ? t.showFewerDues : `${t.showAllDues} (${formatCount(dayClose.due_follow_up.entries.filter((e) => dueKind === "all" || e.party_kind === dueKind).length)})`}
                  </button>
                )}
                </>
              )}
            </section>
            <dl className="stats">
              <div><dt>{t.cancelledSales}</dt><dd>{formatCount(dayClose.cancelled_sale_count)}</dd></div>
              <div><dt>{t.cancelledPayments}</dt><dd>{formatCount(dayClose.cancelled_payment_count)}</dd></div>
            </dl>
            <section aria-label={t.topItems}>
              <h3>{t.topItems}</h3>
              {dayClose.top_items.length === 0 ? (
                <EmptyState compact icon={<ChartIcon size={18} />} text={t.noItemActivity} />
              ) : (
                <ul className="rows compact-rows due-list">
                  {dayClose.top_items.map((row) => (
                    <li key={`${row.item_name}-${row.unit_name}`}>
                      <span>{row.item_name} <small>{row.quantity} {row.unit_name} · {formatCount(row.sale_count)} {t.sales}</small></span>
                      <strong>{formatMoney(row.total)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
      )}

      {tab === "daily" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("daily")} aria-labelledby={tabId("daily")}>
        {dashboard && (
          <dl className="stats daily-stats">
            <div><dt>{t.turnover}</dt><dd>{formatMoney(dashboard.turnover)}</dd></div>
            <div><dt>{t.received}</dt><dd>{formatMoney(dashboard.received)}</dd></div>
            <div><dt>{t.paid}</dt><dd>{formatMoney(dashboard.paid)}</dd></div>
            <div><dt>{t.farmerPayable}</dt><dd>{formatMoney(dashboard.farmer_payable)}</dd></div>
            <div><dt>{t.wholesalerOutstanding}</dt><dd>{formatMoney(dashboard.wholesaler_outstanding)}</dd></div>
          </dl>
        )}
        <div className="date-range">
        <DatePicker label={t.from} value={from} onChange={setFrom} locale={locale} dateFormat={dateFormat} todayLabel={t.today} max={to} field="from" error={dateRange(from, to) ? t.valDateRange : undefined} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
        <DatePicker label={t.to} value={to} onChange={setTo} locale={locale} dateFormat={dateFormat} todayLabel={t.today} min={from} field="to" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
        </div>
        <button
          className="primary"
          onClick={() =>
            void (async () => {
              try {
                setActivity(await api.itemActivity(from, to)); setActivityPage(0);
              } catch (error) {
                notify(errorText(error, t), true);
              }
            })()
          }
        >
          {t.itemActivity}
        </button>
        <ul className="rows compact-rows">
          {activity.slice(activityPage * pageSize, (activityPage + 1) * pageSize).map((row) => (
            <li key={`${row.item_name}-${row.unit_name}`}>
              <span>{row.item_name} <small>{row.quantity} {row.unit_name} · {row.sale_count}</small></span>
              <strong>{formatMoney(row.total)}</strong>
            </li>
          ))}
        </ul>
        {activity.length === 0 && <EmptyState compact icon={<ChartIcon size={18} />} text={t.noItemActivity} />}
        <Pagination t={t} total={activity.length} page={activityPage} pageSize={pageSize} onPage={setActivityPage} onPageSize={(size) => { setPageSize(size); setActivityPage(0); setLedgerPage(0); }} />
        <div className="action-row">
        <button
          className="ghost"
          onClick={() =>
            void run(async () => {
              const path = await api.exportCsv(from, to);
              return path ? `${t.exportCsv}: ${path}` : null;
            })
          }
        >
          <DownloadIcon size={14} /> {t.exportCsv}
        </button>
        <button
          className="ghost"
          onClick={() =>
            void run(async () => {
              const path = await api.exportDailyPdf(date);
              if (path) notify(t.pdfSaved, false, { label: t.openFile, run: () => void api.openFile(path) });
              return null;
            })
          }
        >
          <FileTextIcon size={14} /> {t.exportPdfDaily}
        </button>
        </div>
      </div>
      )}

      {tab === "party" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("party")} aria-labelledby={tabId("party")}>
        <div ref={partyRef}>
        <SearchableSelect
          label={`${t.farmer} / ${t.wholesaler}`}
          emptyText={t.noPeoplePicker}
          noMatchText={t.noMatch}
          value={ledgerParty}
          required
          field="party"
          error={partyAttempted && !ledgerParty ? t.valSelectParty : undefined}
          clearable
          placeholder={t.search}
          options={parties.map((party) => partyOption(t, party, true))}
          onChange={(value) => { setLedgerParty(value); setLedgerPage(0); setLedgerLoaded(false); setLedger([]); setLedgerTotal(0); }}
        />
        </div>
        <div className="action-row">
        <button
          className="primary"
          disabled={busy}
          onClick={() => {
            if (!ledgerParty) {
              setPartyAttempted(true);
              requestAnimationFrame(() => focusField(partyRef.current, "party"));
              return;
            }
            void (async () => {
              try {
                const result = await api.partyLedgerPage(ledgerParty, pageSize, 0);
                setLedger(result.items);
                setLedgerTotal(result.total);
                setLedgerPage(0);
                setLedgerLoaded(true);
              } catch (error) {
                notify(errorText(error, t), true);
              }
            })();
          }}
        >
          {t.partyLedger}
        </button>
        <button
          className="ghost"
          disabled={busy || !ledgerParty}
          onClick={() => onOpenProfile(ledgerParty)}
        >
          {t.viewProfile}
        </button>
        <button
          className="ghost"
          disabled={busy || !ledgerParty}
          onClick={() =>
            void run(async () => {
              const path = await api.exportPartyLedgerPdf(ledgerParty);
              if (path) notify(t.pdfSaved, false, { label: t.openFile, run: () => void api.openFile(path) });
              return null;
            })
          }
        >
          <FileTextIcon size={14} /> {t.exportPdfLedger}
        </button>
        </div>
        {!ledgerLoaded && <EmptyState compact icon={<BookIcon size={18} />} text={t.pickPartyFirst} />}
        {ledgerLoaded && ledger.length === 0 && <EmptyState compact icon={<BookIcon size={18} />} text={t.noMovements} />}
        <ul className="rows compact-rows master-list">
          {ledger.map((entry) => (
            <li key={entry.id}>
              <span>{formatBusinessDateTime(entry.business_date, entry.created_at, locale, dateFormat, timeFormat)} <small>{movementLabel(t, entry.movement_type)}</small></span>
              <span className="row-end"><strong>{formatMoney(entry.amount)}</strong> <small>{t.balance}: {formatMoney(entry.running_balance)}</small></span>
            </li>
          ))}
        </ul>
        {ledgerLoaded && (
          <Pagination t={t} total={ledgerTotal} page={ledgerPage} pageSize={pageSize} onPage={setLedgerPage} onPageSize={(size) => { setPageSize(size); setActivityPage(0); setLedgerPage(0); }} />
        )}
      </div>
      )}

      {tab === "backup" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("backup")} aria-labelledby={tabId("backup")}>
        <div className="hint-group">
          <p className="hint">{t.backupRestoreHelp}</p>
          <p className="hint">{t.standaloneNote}</p>
        </div>
        <div className="action-row">
        <button
          className="primary"
          onClick={() =>
            void run(async () => {
              const result = await api.backupToFile();
              return result ? `${t.backup}: ${result.path}` : null;
            })
          }
        >
          <DownloadIcon size={14} /> {t.backupToFile}
        </button>
        <button
          className="ghost"
          onClick={() =>
            void (async () => {
              try {
                setPreview(await api.previewImportFile());
              } catch (error) {
                notify(errorText(error, t), true);
              }
            })()
          }
        >
          <UploadIcon size={14} /> {t.importBackup}
        </button>
        </div>
        {preview && (
          <BackupPreviewCard
            t={t} locale={locale} dateFormat={dateFormat} timeFormat={timeFormat} title={t.importPreview} preview={preview}
            understood={importUnderstood} onUnderstood={setImportUnderstood} busy={busy}
            onCancel={() => { setPreview(null); setImportUnderstood(false); }}
            onConfirm={() => void run(async () => {
              const result = await api.importBackupFile(preview.path, preview.file_sha256);
              clearLocalState();
              onImported();
              return `${t.restore}: ${t.safetyCopy} ${result.safety_backup_path}`;
            })}
          />
        )}
        <h3>{t.autoBackups}</h3>
        <ul className="rows compact-rows">
          {autoBackups.map((backup) => (
            <li key={backup.name}>
              <span>{backup.name}</span>
              <button
                className="ghost"
                disabled={busy}
                onClick={() =>
                  void (async () => {
                    try {
                      setAutoPreview(await api.previewAutoBackup(backup.name));
                      setAutoUnderstood(false);
                    } catch (error) {
                      notify(errorText(error, t), true);
                    }
                  })()
                }
              >
                {t.restore}
              </button>
            </li>
          ))}
          {autoBackups.length === 0 && <li><EmptyState compact icon={<ShieldIcon size={18} />} title={t.autoBackups} text={t.noAutoBackupsYet} /></li>}
        </ul>
        {autoPreview && (
          <BackupPreviewCard
            t={t} locale={locale} dateFormat={dateFormat} timeFormat={timeFormat} title={t.restoreAutoBackup} preview={autoPreview}
            understood={autoUnderstood} onUnderstood={setAutoUnderstood} busy={busy}
            onCancel={() => { setAutoPreview(null); setAutoUnderstood(false); }}
            onConfirm={() => void run(async () => {
              const name = autoPreview.path.split(/[\/]/).pop() ?? "";
              const safety = await api.restoreAutoBackup(name, autoPreview.file_sha256);
              clearLocalState();
              onImported();
              return `${t.restore}: ${t.safetyCopy} ${safety}`;
            })}
          />
        )}
      </div>
      )}

      {tab === "diagnostics" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("diagnostics")} aria-labelledby={tabId("diagnostics")}>
        {diagnostics ? (
          <>
          <dl className="stats">
            <div><dt>{t.database}</dt><dd>{diagnostics.database_healthy ? t.healthy : t.unavailable}</dd></div>
            <div><dt>{t.databaseLocation}</dt><dd className="path-cell">{diagnostics.database_path ?? "-"}</dd></div>
            <div><dt>{t.schema}</dt><dd>{diagnostics.schema_version}</dd></div>
            <div><dt>{t.lastBackup}</dt><dd>{diagnostics.last_backup_at ? formatDisplayDateTime(diagnostics.last_backup_at, locale, dateFormat, timeFormat) : "-"}</dd></div>
            <div><dt>Version</dt><dd>{diagnostics.app_version}</dd></div>
          </dl>
          {diagnostics.database_path && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                void copyText(diagnostics.database_path ?? "").then((ok) =>
                  notify(ok ? t.copied : t.copyFailed, !ok),
                );
              }}
            >
              {t.copyPath}
            </button>
          )}
          </>
        ) : (
          <EmptyState compact icon={<ShieldIcon size={18} />} title={t.diagnostics} text={t.diagnosticsUnavailable} actionLabel={t.retry} onAction={() => void onChanged()} />
        )}
      </div>
      )}
    </section>
  );
}
