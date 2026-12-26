import { useState } from "react";
import {
  api,
  type Dashboard,
  type Diagnostics,
  type ItemActivity,
  type LedgerEntry,
  type Party,
} from "../../shared/api/client";
import { formatMoney, todayIso, type MessageKey } from "../../shared/i18n/messages";

interface Props {
  t: Record<MessageKey, string>;
  dashboard: Dashboard | null;
  diagnostics: Diagnostics | null;
  parties: Party[];
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

export function Reports({ t, dashboard, diagnostics, parties, onChanged, notify }: Props) {
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [activity, setActivity] = useState<ItemActivity[]>([]);
  const [ledgerParty, setLedgerParty] = useState("");
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [backupPath, setBackupPath] = useState("bazar-ledger-backup.db");
  const [restorePath, setRestorePath] = useState("");
  const [csvPath, setCsvPath] = useState("bazar-ledger-sales.csv");
  const [serverUrl, setServerUrl] = useState("http://127.0.0.1:8080");
  const [token, setToken] = useState("");

  async function run(action: () => Promise<string>) {
    try {
      notify(await action());
      await onChanged();
    } catch (error) {
      notify(String(error), true);
    }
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
        <label>{t.from}<input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label>
        <label>{t.to}<input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label>
        <button
          className="primary"
          onClick={() =>
            void (async () => {
              try {
                setActivity(await api.itemActivity(from, to));
              } catch (error) {
                notify(String(error), true);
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
        <label>{t.filePath}<input value={csvPath} onChange={(event) => setCsvPath(event.target.value)} /></label>
        <button className="ghost" onClick={() => void run(() => api.exportCsv(from, to, csvPath))}>
          {t.exportCsv}
        </button>
      </section>

      <section className="panel">
        <h2>{t.partyLedger}</h2>
        <label>{t.farmer} / {t.wholesaler}
          <select value={ledgerParty} onChange={(event) => setLedgerParty(event.target.value)}>
            <option value="">{t.select}</option>
            {parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
          </select>
        </label>
        <button
          className="primary"
          disabled={!ledgerParty}
          onClick={() =>
            void (async () => {
              try {
                setLedger(await api.partyLedger(ledgerParty));
              } catch (error) {
                notify(String(error), true);
              }
            })()
          }
        >
          {t.partyLedger}
        </button>
        <ul className="rows">
          {ledger.map((entry) => (
            <li key={entry.id}>
              <span>{entry.business_date}<br /><small>{entry.movement_type} · {entry.source_type}</small></span>
              <span><strong>{formatMoney(entry.amount)}</strong><br /><small>{t.balance}: {formatMoney(entry.running_balance)}</small></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t.diagnostics}</h2>
        {diagnostics ? (
          <dl className="stats">
            <div><dt>{t.database}</dt><dd>{diagnostics.database_healthy ? t.healthy : t.unavailable}</dd></div>
            <div><dt>Schema</dt><dd>{diagnostics.schema_version}</dd></div>
            <div><dt>{t.pendingSync}</dt><dd>{diagnostics.pending_sync}</dd></div>
            <div><dt>Failed / conflicts</dt><dd>{diagnostics.failed_sync} / {diagnostics.conflict_count}</dd></div>
            <div><dt>{t.backup}</dt><dd>{diagnostics.last_backup_at ?? "—"}</dd></div>
            <div><dt>{t.sync}</dt><dd>{diagnostics.last_sync_at ?? "—"}</dd></div>
            <div><dt>Version</dt><dd>{diagnostics.app_version}</dd></div>
          </dl>
        ) : (
          <p className="empty">{t.unavailable}</p>
        )}
        <label>{t.backup} {t.filePath}<input value={backupPath} onChange={(event) => setBackupPath(event.target.value)} /></label>
        <button className="primary" onClick={() => void run(async () => `${t.backup}: ${await api.backup(backupPath)}`)}>
          {t.backup}
        </button>
        <label>{t.restore} {t.filePath}<input value={restorePath} onChange={(event) => setRestorePath(event.target.value)} /></label>
        <button
          className="ghost danger"
          disabled={!restorePath}
          onClick={() => {
            if (window.confirm(`${t.restore}: ${restorePath}`)) {
              void run(async () => `${t.restore}: safety copy ${await api.restore(restorePath)}`);
            }
          }}
        >
          {t.restore}
        </button>
        <label>{t.serverUrl}<input value={serverUrl} onChange={(event) => setServerUrl(event.target.value)} /></label>
        <label>{t.syncToken}<input type="password" value={token} onChange={(event) => setToken(event.target.value)} /></label>
        <button
          className="primary"
          onClick={() =>
            void run(async () => {
              const result = await api.syncNow(serverUrl, token);
              return `${t.sync}: accepted ${result.accepted}, duplicates ${result.duplicates}, conflicts ${result.conflicts}, pulled ${result.pulled}`;
            })
          }
        >
          {t.sync}
        </button>
      </section>
    </div>
  );
}
