import { useEffect, useRef, useState } from "react";
import {
  api,
  isDesktop,
  type Dashboard,
  type DayClose,
  type Diagnostics,
  type Item,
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
  formatQuantity,
  localizeDigits,
  movementLabel,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { useBusy } from "../../shared/ui/useBusy";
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
import { AlertIcon, BookIcon, ChartIcon, CopyIcon, DownloadIcon, FileTextIcon, ShieldIcon, WalletIcon } from "../../shared/ui/icons";
import { copyText, daySummaryText } from "../../shared/receipt/receiptText";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { EmptyState } from "../../shared/ui/Section";
import { PartyIdentity } from "../../shared/party/PartyAvatar";
import { ProfitPanel } from "../arot/ProfitPanel";
import { PriceHistoryPanel } from "./PriceHistoryPanel";
import { Tabs, tabId, tabPanelId } from "../../shared/ui/Tabs";
import { ActionButton } from "../../shared/ui/ActionButton";
export { BackupPreviewCard } from "../../shared/backup/BackupPreviewCard";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  date: string;
  dashboard: Dashboard | null;
  diagnostics: Diagnostics | null;
  parties: Party[];
  items: Item[];
  refreshKey: number;
  onOpenProfile: (partyId: string) => void;
  onRecordMoney?: ((partyId: string, kind: PartyKind) => void) | undefined;
  store?: StoreProfile | null | undefined;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
}


export function Reports({ t, locale, dateFormat, timeFormat, date, dashboard, diagnostics, parties, items, refreshKey, onOpenProfile, onRecordMoney, store, onChanged, notify }: Props) {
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
  const [tab, setTab] = useState<"closing" | "profit" | "prices" | "daily" | "party" | "diagnostics">("closing");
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


  async function run(action: () => Promise<string | null>) {
    await runBusy(async () => {
      try {
        const message = await action();
        if (message) {
          notify(message);
          await onChanged();
        }
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  const tabs = [
    { id: "closing" as const, label: t.dayClose, icon: <WalletIcon size={16} /> },
    { id: "profit" as const, label: t.profit, icon: <ChartIcon size={16} /> },
    { id: "prices" as const, label: t.priceChanges, icon: <ChartIcon size={16} /> },
    { id: "daily" as const, label: t.dailyReport, icon: <ChartIcon size={16} /> },
    { id: "party" as const, label: t.partyLedger, icon: <BookIcon size={16} /> },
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
            <dl className="stats">
              <div><dt>{t.totalKg}</dt><dd>{formatQuantity(dayClose.total_kg ?? "0")} {t.kg}</dd></div>
              <div><dt>{t.commissionIncome}</dt><dd>{formatMoney(dayClose.commission_total ?? "0")}</dd></div>
              <div><dt>{t.expenses}</dt><dd>{formatMoney(dayClose.expenses_total ?? "0")}</dd></div>
              <div><dt>{t.netProfit}</dt><dd>{formatMoney(dayClose.net_profit ?? "0")}</dd></div>
              <div><dt>{t.khajnaCharged}</dt><dd>{formatMoney(dayClose.khajna_charged ?? "0")}</dd></div>
              <div><dt>{t.khajnaOwed}</dt><dd>{formatMoney(dayClose.khajna_owed ?? "0")}</dd></div>
            </dl>
            <div className={`backup-line${dayClose.backup_status === "recent" ? "" : " backup-line-warn"}`} role="status">
              {dayClose.backup_status === "recent" ? <ShieldIcon size={16} /> : <AlertIcon size={16} />}
              <span>
                <strong>{dayClose.backup_status === "missing" ? t.backupMissing : dayClose.backup_status === "old" ? t.backupOld : t.backupToday}</strong>
                {dayClose.last_backup_at
                  ? ` ${t.lastBackup}: ${formatDisplayDateTime(dayClose.last_backup_at, locale, dateFormat, timeFormat)}${dayClose.backup_age_days !== null && dayClose.backup_age_days > 0 ? ` · ${formatCount(dayClose.backup_age_days)} ${t.daysOld}` : ""}`
                  : ""}
              </span>
              <ActionButton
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
              </ActionButton>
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
                          meta={`${entry.party_kind === "farmer" ? t.farmer : t.wholesaler}${entry.active ? "" : ` · ${t.inactive}`}${entry.phone ? ` · ${localizeDigits(entry.phone)}` : ""} · ${t.oldestDue}: ${formatDisplayDate(entry.oldest_due_date, locale, dateFormat)}${entry.last_payment_date ? ` · ${entry.party_kind === "farmer" ? t.lastPayment : t.lastReceipt}: ${formatDisplayDate(entry.last_payment_date, locale, dateFormat)}` : ""}${entry.last_activity_date ? ` · ${t.lastActivity}: ${formatDisplayDate(entry.last_activity_date, locale, dateFormat)}` : ""}`}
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
                      <span>{row.item_name} <small>{formatQuantity(row.quantity)} {row.unit_name} · {formatCount(row.sale_count)} {t.sales}</small></span>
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

      {tab === "profit" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("profit")} aria-labelledby={tabId("profit")}>
        <ProfitPanel t={t} locale={locale} dateFormat={dateFormat} refreshKey={refreshKey} onChanged={onChanged} notify={notify} />
      </div>
      )}

      {tab === "prices" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("prices")} aria-labelledby={tabId("prices")}>
        <PriceHistoryPanel t={t} locale={locale} dateFormat={dateFormat} items={items} refreshKey={refreshKey} notify={notify} />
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
        <ActionButton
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
        </ActionButton>
        <ul className="rows compact-rows">
          {activity.slice(activityPage * pageSize, (activityPage + 1) * pageSize).map((row) => (
            <li key={`${row.item_name}-${row.unit_name}`}>
              <span>{row.item_name} <small>{formatQuantity(row.quantity)} {row.unit_name} · {formatCount(row.sale_count)}</small></span>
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
        <ActionButton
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
        </ActionButton>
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

      {tab === "diagnostics" && (
      <div className="report-tab" role="tabpanel" id={tabPanelId("diagnostics")} aria-labelledby={tabId("diagnostics")}>
        {diagnostics ? (
          <>
          <dl className="stats">
            <div><dt>{t.database}</dt><dd>{diagnostics.database_healthy ? t.healthy : t.unavailable}</dd></div>
            <div><dt>{t.databaseLocation}</dt><dd className="path-cell">{diagnostics.database_path ?? "-"}</dd></div>
            <div><dt>{t.schema}</dt><dd>{formatCount(diagnostics.schema_version)}</dd></div>
            <div><dt>{t.lastBackup}</dt><dd>{diagnostics.last_backup_at ? formatDisplayDateTime(diagnostics.last_backup_at, locale, dateFormat, timeFormat) : "-"}</dd></div>
            <div><dt>Version</dt><dd>{localizeDigits(diagnostics.app_version)}</dd></div>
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
