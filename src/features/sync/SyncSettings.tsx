import { useCallback, useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type BackupPreview,
  type RemoteBackup,
  type SyncConfig,
} from "../../shared/api/client";
import { errorText, formatCount, numberLocale, type MessageKey } from "../../shared/i18n/messages";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { Checkbox } from "../../shared/ui/Checkbox";
import { TextField } from "../../shared/validation/Field";
import { ConfirmDialog, fill } from "../../shared/ui/ConfirmDialog";
import { formatDisplayDate, storedDateFormat } from "../../shared/date/dateFormat";
import { useModalFocus } from "../../shared/ui/useModalFocus";
import { ActionButton, reportActionResult } from "../../shared/ui/ActionButton";


/** Cloud download preview as a proper dialog (owner rule 2026-12-30):
 * never expands inline inside Settings and pushes the page down. */
function SyncPreviewDialog({ t, preview, busy, onCancel, onConfirm }: {
  t: Record<MessageKey, string>; preview: BackupPreview; busy: boolean;
  onCancel: () => void; onConfirm: () => void;
}) {
  const panelRef = useModalFocus<HTMLDivElement>(() => { if (!busy) onCancel(); });
  return (
    <div className="modal-backdrop" role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <div className="modal-panel backup-dialog" role="dialog" aria-modal="true"
        aria-label={t.syncPreviewTitle} ref={panelRef}>
        <div className="backup-preview-head"><div><h3>{t.syncPreviewTitle}</h3></div></div>
        <div className="backup-dialog-body">
          <p className="hint">
            {formatCount(preview.counts.parties)} · {formatCount(preview.counts.sales)} ·{" "}
            {preview.summary.first_business_date ? formatDisplayDate(preview.summary.first_business_date, numberLocale(), storedDateFormat()) : ""} –{" "}
            {preview.summary.last_business_date ? formatDisplayDate(preview.summary.last_business_date, numberLocale(), storedDateFormat()) : ""}
          </p>
          <p className="hint" role="alert"><strong>{t.replaceWarningTitle}</strong> {t.replaceWarningStep1} {t.replaceWarningStep2}</p>
        </div>
        <div className="action-row dialog-actions">
          <button type="button" className="ghost" disabled={busy} onClick={onCancel}>{t.cancel}</button>
          <ActionButton type="button" className="primary danger-solid" disabled={busy} onClick={onConfirm}>
            {t.syncConfirmDownload}
          </ActionButton>
        </div>
      </div>
    </div>
  );
}

/**
 * Cloud backup sync settings (Phase A: Google Drive). The owner
 * connects their own account; nothing is stored by us and there is
 * no server. Download always previews first and only replaces data
 * after explicit confirmation, with a safety backup.
 */
export function SyncSettings({
  t,
  notify,
  onImported,
}: {
  t: Record<MessageKey, string>;
  notify: (message: string) => void;
  onImported: () => void;
}) {
  const [config, setConfig] = useState<SyncConfig | null>(null);
  const [provider, setProvider] = useState("google-drive");
  const [webdavUrl, setWebdavUrl] = useState("");
  const [webdavUser, setWebdavUser] = useState("");
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [remote, setRemote] = useState<RemoteBackup[]>([]);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [conflicts, setConflicts] = useState<
    Array<{ id: string; entity_type: string; reason: string }>
  >([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const refresh = useCallback(async () => {
    if (!isDesktop()) return;
    try {
      const status = await api.syncStatus();
      setConfig(status);
      if (status.provider) {
        setRemote(await api.syncListRemote());
        setConflicts(await api.syncConflicts());
      }
    } catch (err) {
      setError(errorText(err, t));
    }
  }, [t]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!isDesktop()) return <p className="hint">{t.syncIntro}</p>;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      reportActionResult("failure");
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sync-settings">
      <p className="hint">{t.syncIntro}</p>
      {!config?.provider ? (
        <>
          <p className="hint">{t.syncSetupHint}</p>
          <SearchableSelect
            label={t.syncProvider}
            value={provider}
            searchable={false}
            options={[
              { value: "google-drive", label: "Google Drive" },
              { value: "dropbox", label: "Dropbox" },
              { value: "onedrive", label: "OneDrive" },
              { value: "webdav", label: "WebDAV" },
            ]}
            onChange={setProvider}
          />
          {provider === "webdav" ? (
            <>
              <TextField label={t.syncWebdavUrl} field="webdavUrl" value={webdavUrl} onChange={setWebdavUrl} />
              <TextField label={t.syncWebdavUser} field="webdavUser" value={webdavUser} onChange={setWebdavUser} />
              <TextField label={t.syncWebdavPass} field="webdavPass" type="password" value={clientSecret} onChange={setClientSecret} />
            </>
          ) : (
            <>
              <TextField label={provider === "google-drive" ? t.syncClientId : t.syncAppKey} field="syncClientId" value={clientId} onChange={setClientId} />
              <TextField label={provider === "google-drive" ? t.syncClientSecret : t.syncAppSecret} field="syncClientSecret" type="password" value={clientSecret} onChange={setClientSecret} />
            </>
          )}
          <ActionButton
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                if (provider === "google-drive") setConfig(await api.syncConnectGoogle(clientId, clientSecret));
                else if (provider === "dropbox") setConfig(await api.syncConnectDropbox(clientId, clientSecret));
                else if (provider === "onedrive") setConfig(await api.syncConnectOnedrive(clientId, clientSecret));
                else setConfig(await api.syncConnectWebdav(webdavUrl, webdavUser, clientSecret));
                setClientSecret("");
                await refresh();
              })
            }
          >
            {provider === "google-drive" ? t.syncConnectGoogle : provider === "dropbox" ? t.syncConnectDropbox : provider === "onedrive" ? t.syncConnectOnedrive : t.syncConnectWebdav}
          </ActionButton>
        </>
      ) : (
        <>
          <p className="hint">
            {t.syncConnectedAs}: <strong>{config.account}</strong>
            {" · "}
            {t.syncLastSync}: {config.last_sync_at ?? t.syncNever}
          </p>
          <SearchableSelect
            label={t.syncAuto}
            value={config.auto_mode}
            searchable={false}
            options={[
              { value: "off", label: t.syncAutoOff },
              { value: "15m", label: t.syncAuto15 },
              { value: "1h", label: t.syncAuto1h },
              { value: "close", label: t.syncAutoClose },
            ]}
            onChange={(value) =>
              void run(async () =>
                setConfig(await api.syncSetAuto(value, config.encrypt)),
              )
            }
          />
          <Checkbox
            label={t.syncEncrypt}
            checked={config.encrypt}
            onChange={(checked) =>
              void run(async () =>
                setConfig(await api.syncSetAuto(config.auto_mode, checked)),
              )
            }
          />
          {config.encrypt && (
            <TextField
              label={t.syncPassphrase}
              field="syncPassphrase"
              type="password"
              value={passphrase}
              onChange={setPassphrase}
            />
          )}
          <div className="action-row">
            <ActionButton
              type="button"
              className="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const result = await api.syncUpload(
                    config.encrypt ? passphrase : null,
                  );
                  if (result.conflict) setError(t.syncConflict);
                  notify(result.file_name);
                  await refresh();
                })
              }
            >
              {t.syncUploadNow}
            </ActionButton>
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={() => setConfirmDisconnect(true)}
            >
              {t.syncDisconnect}
            </button>
          </div>
          <div className="action-row">
            <button
              type="button"
              className="ghost"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  const reports = await api.syncDevicesNow();
                  const conflictsFound = reports.reduce((sum, r) => sum + r.conflicts, 0);
                  if (conflictsFound > 0) setError(t.syncConflict);
                  await refresh();
                })
              }
            >
              {t.syncDevices}
            </button>
          </div>
          {conflicts.length > 0 && (
            <>
              <h3>{t.syncConflicts}</h3>
              <ul className="rows compact-rows">
                {conflicts.map((conflict) => (
                  <li key={conflict.id}>
                    <span>
                      <strong>{conflict.entity_type}</strong>
                      <small> {conflict.reason}</small>
                    </span>
                    <span className="action-row">
                      <button type="button" className="ghost" disabled={busy}
                        onClick={() => void run(async () => { await api.syncResolveConflict(conflict.id, false); await refresh(); })}>
                        {t.syncKeepMine}
                      </button>
                      <button type="button" className="ghost" disabled={busy}
                        onClick={() => void run(async () => { await api.syncResolveConflict(conflict.id, true); await refresh(); })}>
                        {t.syncKeepTheirs}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>{t.syncRemoteBackups}</h3>
          {remote.length === 0 ? (
            <p className="hint">{t.syncNever}</p>
          ) : (
            <ul className="rows compact-rows">
              {remote.map((item) => (
                <li key={item.file.id}>
                  <span>
                    <strong>{item.file.name}</strong>
                    <small>
                      {" "}
                      {item.manifest?.device_name ?? ""}{" "}
                      {item.manifest?.uploaded_at ?? item.file.modified_at}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="ghost"
                    disabled={busy}
                    onClick={() =>
                      void run(async () =>
                        setPreview(
                          await api.syncDownloadPreview(
                            item.file.id,
                            item.file.name,
                            passphrase || null,
                          ),
                        ),
                      )
                    }
                  >
                    {t.syncDownload}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {preview && (
            <SyncPreviewDialog
              t={t}
              preview={preview}
              busy={busy}
              onCancel={() => setPreview(null)}
              onConfirm={() =>
                void run(async () => {
                  await api.syncDownloadConfirm(preview.file_sha256);
                  setPreview(null);
                  onImported();
                })
              }
            />
          )}
        </>
      )}
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
          {confirmDisconnect && config && (
        <ConfirmDialog
          t={t}
          title={t.disconnectCloud}
          body={fill(t.disconnectCloudBody, { provider: config.provider ?? "" })}
          confirmLabel={t.disconnectCloud}
          busy={busy}
          onCancel={() => setConfirmDisconnect(false)}
          onConfirm={() => {
            setConfirmDisconnect(false);
            void run(async () => {
              setConfig(await api.syncDisconnect());
              setRemote([]);
            });
          }}
        />
      )}
</div>
  );
}
