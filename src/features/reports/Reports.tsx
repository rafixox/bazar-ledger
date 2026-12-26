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
import { DownloadIcon, FileTextIcon, UploadIcon } from "../../shared/ui/icons";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  date: string;
  dashboard: Dashboard | null;
  diagnostics: Diagnostics | null;
  parties: Party[];
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  onImported: () => void;
  notify: (message: string, error?: boolean) => void;
}

export function Reports({ t, locale, date, dashboard, diagnostics, parties, onOpenProfile, onChanged, onImported, notify }: Props) {
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [activity, setActivity] = useState<ItemActivity[]>([]);
  const [ledgerParty, setLedgerParty] = useState("");
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [importUnderstood, setImportUnderstood] = useState(false);
  const [autoBackups, setAutoBackups] = useState<AutoBackup[]>([]);
  const [autoPreview, setAutoPreview] = useState<BackupPreview | null>(null);
  const [autoUnderstood, setAutoUnderstood] = useState(false);
  const { busy, run: runBusy } = useBusy();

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

  return (
    <div className="grid">
      <section className="panel">
        <h2>{t.reports}</h2>
        {dashboard && (
          <dl className="stats">
            <div><dt>{t.turnover}</dt><dd>{formatMoney(dashboard.turnover)}</dd></div>
            <div><dt>{t.received}</dt><dd>{formatMoney(dashboard.received)}</dd></div>
            <div><dt>{t.paid}</dt><dd>{formatMoney(dashboard.paid)}</dd></div>
            <div><dt>{t.farmerPayable}</dt><dd>{formatMoney(dashboard.farmer_payable)}</dd></div>
            <div><dt>{t.wholesalerOutstanding}</dt><dd>{formatMoney(dashboard.wholesaler_outstanding)}</dd></div>
          </dl>
        )}
        <DatePicker label={t.from} value={from} onChange={setFrom} locale={locale} todayLabel={t.today} max={to} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
        <DatePicker label={t.to} value={to} onChange={setTo} locale={locale} todayLabel={t.today} min={from} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
        <button
          className="primary"
          onClick={() =>
            void (async () => {
              try {
                setActivity(await api.itemActivity(from, to));
              } catch (error) {
                notify(errorText(error, t), true);
              }
            })()
          }
        >
          {t.itemActivity}
        </button>
        <ul className="rows">
          {activity.map((row) => (
            <li key={`${row.item_name}-${row.unit_name}`}>
              <span>{row.item_name}<br /><small>{row.quantity} {row.unit_name} · {row.sale_count}</small></span>
              <strong>{formatMoney(row.total)}</strong>
            </li>
          ))}
        </ul>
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
      </section>

      <section className="panel">
        <h2>{t.partyLedger}</h2>
        <SearchableSelect
          label={`${t.farmer} / ${t.wholesaler}`}
          value={ledgerParty}
          clearable
          placeholder={t.search}
          options={parties.map((party) => ({
            value: party.id,
            label: party.name,
            subtitle: `${party.code} · ${party.kind === "farmer" ? t.farmer : t.wholesaler} · ${formatMoney(party.balance)}`,
          }))}
          onChange={setLedgerParty}
        />
        <button
          className="primary"
          disabled={busy || !ledgerParty}
          onClick={() =>
            void (async () => {
              try {
                setLedger(await api.partyLedger(ledgerParty));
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
        <ul className="rows">
          {ledger.map((entry) => (
            <li key={entry.id}>
              <span>{entry.business_date}<br /><small>{movementLabel(t, entry.movement_type)}</small></span>
              <span><strong>{formatMoney(entry.amount)}</strong><br /><small>{t.balance}: {formatMoney(entry.running_balance)}</small></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t.backup} / {t.importBackup}</h2>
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
        <ul className="rows">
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
          {autoBackups.length === 0 && <li><span className="empty">-</span></li>}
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
        <h3>{t.diagnostics}</h3>
        {diagnostics ? (
          <dl className="stats">
            <div><dt>{t.database}</dt><dd>{diagnostics.database_healthy ? t.healthy : t.unavailable}</dd></div>
            <div><dt>{t.databaseLocation}</dt><dd>{diagnostics.database_path ?? "-"}</dd></div>
            <div><dt>{t.schema}</dt><dd>{diagnostics.schema_version}</dd></div>
            <div><dt>{t.lastBackup}</dt><dd>{diagnostics.last_backup_at ? new Date(diagnostics.last_backup_at).toLocaleString(locale === "bn" ? "bn-BD" : "en-GB") : "-"}</dd></div>
            <div><dt>Version</dt><dd>{diagnostics.app_version}</dd></div>
          </dl>
        ) : (
          <p className="empty">{t.unavailable}</p>
        )}
      </section>
    </div>
  );
}
