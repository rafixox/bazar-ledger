import { useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type AutoBackup,
  type BackupPreview,
  type Dashboard,
  type Diagnostics,
  type ItemActivity,
  type LedgerEntry,
  type Party,
} from "../../shared/api/client";
import {
  errorText,
  formatMoney,
  movementLabel,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { useBusy } from "../../shared/ui/useBusy";
import { Checkbox } from "../../shared/ui/Checkbox";
import { DatePicker } from "../../shared/ui/DatePicker";
import { BookIcon, ChartIcon, DownloadIcon, FileTextIcon, ShieldIcon, UploadIcon } from "../../shared/ui/icons";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { EmptyState } from "../../shared/ui/Section";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  date: string;
  dashboard: Dashboard | null;
  diagnostics: Diagnostics | null;
  parties: Party[];
  refreshKey: number;
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  onImported: () => void;
  notify: (message: string, error?: boolean) => void;
}

export function Reports({ t, locale, date, dashboard, diagnostics, parties, refreshKey, onOpenProfile, onChanged, onImported, notify }: Props) {
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [activity, setActivity] = useState<ItemActivity[]>([]);
  const [ledgerParty, setLedgerParty] = useState("");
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
  const [tab, setTab] = useState<"daily" | "party" | "backup" | "diagnostics">("daily");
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
    { id: "daily" as const, label: t.dailyReport, icon: <ChartIcon size={16} /> },
    { id: "party" as const, label: t.partyLedger, icon: <BookIcon size={16} /> },
    { id: "backup" as const, label: t.backupRestore, icon: <ShieldIcon size={16} /> },
    { id: "diagnostics" as const, label: t.diagnostics, icon: <ShieldIcon size={16} /> },
  ];

  return (
    <section className="panel master-panel" aria-label={t.reports}>
      <div className="master-tabs" role="tablist" aria-label={t.reports}>
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={tab === entry.id}
            className={tab === entry.id ? "master-tab active" : "master-tab"}
            onClick={() => setTab(entry.id)}
          >
            {entry.icon} {entry.label}
          </button>
        ))}
      </div>
      {tab === "daily" && (
      <div aria-label={t.dailyReport}>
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
        <DatePicker label={t.from} value={from} onChange={setFrom} locale={locale} todayLabel={t.today} max={to} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
        <DatePicker label={t.to} value={to} onChange={setTo} locale={locale} todayLabel={t.today} min={from} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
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
              return path ? `${t.exportPdfDaily}: ${path}` : null;
            })
          }
        >
          <FileTextIcon size={14} /> {t.exportPdfDaily}
        </button>
      </div>
      )}

      {tab === "party" && (
      <div aria-label={t.partyLedger}>
        <SearchableSelect
          label={`${t.farmer} / ${t.wholesaler}`}
          emptyText={t.noPeoplePicker}
          noMatchText={t.noMatch}
          value={ledgerParty}
          clearable
          placeholder={t.search}
          options={parties.map((party) => ({
            value: party.id,
            label: party.name,
            subtitle: `${party.code} · ${party.kind === "farmer" ? t.farmer : t.wholesaler} · ${formatMoney(party.balance)}`,
          }))}
          onChange={(value) => { setLedgerParty(value); setLedgerPage(0); setLedgerLoaded(false); setLedger([]); setLedgerTotal(0); }}
        />
        <button
          className="primary"
          disabled={busy || !ledgerParty}
          onClick={() =>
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
            })()
          }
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
              return path ? `${t.exportPdfLedger}: ${path}` : null;
            })
          }
        >
          <FileTextIcon size={14} /> {t.exportPdfLedger}
        </button>
        {!ledgerLoaded && <EmptyState compact icon={<BookIcon size={18} />} text={t.pickPartyFirst} />}
        {ledgerLoaded && ledger.length === 0 && <EmptyState compact icon={<BookIcon size={18} />} text={t.noMovements} />}
        <ul className="rows compact-rows master-list">
          {ledger.map((entry) => (
            <li key={entry.id}>
              <span>{entry.business_date} <small>{movementLabel(t, entry.movement_type)}</small></span>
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
      <div aria-label={t.backupRestore}>
        <p className="hint">{t.backupRestoreHelp}</p>
        <p className="hint">{t.standaloneNote}</p>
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
        {preview && (
          <div className="preview-card" role="group" aria-label={t.importPreview}>
            <h3>{t.importPreview}</h3>
            <dl className="stats">
              <div><dt>{t.filePath}</dt><dd>{preview.path}</dd></div>
              <div><dt>{t.created}</dt><dd>{preview.created_at ?? "-"}</dd></div>
              <div><dt>{t.schema}</dt><dd>{preview.schema_version}</dd></div>
              <div>
                <dt>{t.records}</dt>
                <dd>
                  {preview.counts.parties} / {preview.counts.items} / {preview.counts.sales} / {preview.counts.payments}
                </dd>
              </div>
              <div><dt>{t.salesTotal}</dt><dd>{formatMoney(preview.sales_total)}</dd></div>
              {preview.duplicate_party_groups > 0 && (
                <div>
                  <dt>{t.duplicateGroupsInBackup}</dt>
                  <dd>{preview.duplicate_party_groups}</dd>
                </div>
              )}
              <div><dt>{t.farmerPayable}</dt><dd>{formatMoney(preview.farmer_payable)}</dd></div>
              <div><dt>{t.wholesalerOutstanding}</dt><dd>{formatMoney(preview.wholesaler_outstanding)}</dd></div>
            </dl>
            <p className="hint">{t.importWarning}</p>
            <Checkbox label={t.importUnderstand} checked={importUnderstood} onChange={setImportUnderstood} />
            <button
              className="primary danger-solid"
              disabled={busy || !importUnderstood}
              onClick={() =>
                void run(async () => {
                  const result = await api.importBackupFile(
                    preview.path,
                    preview.file_sha256,
                  );
                  clearLocalState();
                  onImported();
                  return `${t.restore}: ${t.safetyCopy} ${result.safety_backup_path}`;
                })
              }
            >
              {t.confirmImport}
            </button>
            <button className="ghost" onClick={() => { setPreview(null); setImportUnderstood(false); }}>{t.cancel}</button>
          </div>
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
          <div className="preview-card" role="group" aria-label={t.restoreAutoBackup}>
            <h3>{t.restoreAutoBackup}</h3>
            <dl className="stats">
              <div><dt>{t.filePath}</dt><dd>{autoPreview.path}</dd></div>
              <div><dt>{t.schema}</dt><dd>{autoPreview.schema_version}</dd></div>
              <div>
                <dt>{t.records}</dt>
                <dd>
                  {autoPreview.counts.parties} / {autoPreview.counts.items} /{" "}
                  {autoPreview.counts.sales} / {autoPreview.counts.payments}
                </dd>
              </div>
              <div><dt>{t.salesTotal}</dt><dd>{formatMoney(autoPreview.sales_total)}</dd></div>
              <div><dt>{t.farmerPayable}</dt><dd>{formatMoney(autoPreview.farmer_payable)}</dd></div>
              <div><dt>{t.wholesalerOutstanding}</dt><dd>{formatMoney(autoPreview.wholesaler_outstanding)}</dd></div>
            </dl>
            <p className="hint">{t.importWarning}</p>
            <Checkbox label={t.importUnderstand} checked={autoUnderstood} onChange={setAutoUnderstood} />
            <button
              className="primary danger-solid"
              disabled={busy || !autoUnderstood}
              onClick={() =>
                void run(async () => {
                  const name = autoPreview.path.split(/[\\/]/).pop() ?? "";
                  const safety = await api.restoreAutoBackup(
                    name,
                    autoPreview.file_sha256,
                  );
                  clearLocalState();
                  onImported();
                  return `${t.restore}: ${t.safetyCopy} ${safety}`;
                })
              }
            >
              {t.confirmImport}
            </button>
            <button
              className="ghost"
              disabled={busy}
              onClick={() => {
                setAutoPreview(null);
                setAutoUnderstood(false);
              }}
            >
              {t.cancel}
            </button>
          </div>
        )}
      </div>
      )}

      {tab === "diagnostics" && (
      <div aria-label={t.diagnostics}>
        {diagnostics ? (
          <>
          <dl className="stats">
            <div><dt>{t.database}</dt><dd>{diagnostics.database_healthy ? t.healthy : t.unavailable}</dd></div>
            <div><dt>{t.databaseLocation}</dt><dd className="path-cell">{diagnostics.database_path ?? "-"}</dd></div>
            <div><dt>{t.schema}</dt><dd>{diagnostics.schema_version}</dd></div>
            <div><dt>{t.lastBackup}</dt><dd>{diagnostics.last_backup_at ? new Date(diagnostics.last_backup_at).toLocaleString(locale === "bn" ? "bn-BD" : "en-GB") : "-"}</dd></div>
            <div><dt>Version</dt><dd>{diagnostics.app_version}</dd></div>
          </dl>
          {diagnostics.database_path && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(diagnostics.database_path ?? "");
                notify(t.copied);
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
