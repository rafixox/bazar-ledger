import { useCallback, useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type AutoBackup,
  type BackupPreview,
  type Diagnostics,
} from "../../shared/api/client";
import {
  errorText,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import {
  formatDisplayDateTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../../shared/date/dateFormat";
import { useBusy } from "../../shared/ui/useBusy";
import { BackupRestoreDialog } from "../../shared/backup/BackupPreviewCard";
import { EmptyState, SectionHeader } from "../../shared/ui/Section";
import { DownloadIcon, ShieldIcon, UploadIcon } from "../../shared/ui/icons";
import { ActionButton } from "../../shared/ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  diagnostics: Diagnostics | null;
  refreshKey: number;
  onChanged: () => Promise<void>;
  onImported: () => void;
  onOpenCloudSync: () => void;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
}

/** Main drawer Backup and restore page. Local backup file, restore
 * with preview, automatic daily backups, and a pointer to cloud sync
 * in Settings where provider credentials live. */
export function BackupRestore({
  t,
  locale,
  dateFormat,
  timeFormat,
  diagnostics,
  refreshKey,
  onChanged,
  onImported,
  onOpenCloudSync,
  notify,
}: Props) {
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [understood, setUnderstood] = useState(false);
  const [autoBackups, setAutoBackups] = useState<AutoBackup[]>([]);
  const [autoPreview, setAutoPreview] = useState<BackupPreview | null>(null);
  const [autoUnderstood, setAutoUnderstood] = useState(false);
  const { busy, run: runBusy } = useBusy();

  const refreshAutoBackups = useCallback(async () => {
    if (!isDesktop()) return;
    try {
      setAutoBackups(await api.listAutoBackups());
    } catch {
      setAutoBackups([]);
    }
  }, []);

  useEffect(() => {
    void refreshAutoBackups();
  }, [refreshAutoBackups, refreshKey, diagnostics?.last_backup_at]);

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
    <section className="panel master-panel" aria-label={t.backupRestore}>
      <SectionHeader icon={<ShieldIcon size={18} />} title={t.backupRestore} />
      <div className="report-tab">
        <div className="hint-group">
          <p className="hint">{t.backupRestoreHelp}</p>
          <p className="hint">{t.standaloneNote}</p>
          <p className="hint">
            {t.lastBackup}:{" "}
            {diagnostics?.last_backup_at
              ? formatDisplayDateTime(diagnostics.last_backup_at, locale, dateFormat, timeFormat)
              : "-"}
          </p>
        </div>
        <div className="action-row">
          <ActionButton
            type="button"
            className="primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const result = await api.backupToFile();
                if (result) {
                  notify(`${t.backupSaved}: ${result.path}`, false, {
                    label: t.openFile,
                    run: () => void api.openFile(result.path),
                  });
                }
                return null;
              })
            }
          >
            <DownloadIcon size={14} /> {t.backupToFile}
          </ActionButton>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() =>
              void (async () => {
                try {
                  setPreview(await api.previewImportFile());
                  setUnderstood(false);
                } catch (error) {
                  notify(errorText(error, t), true);
                }
              })()
            }
          >
            <UploadIcon size={14} /> {t.importBackup}
          </button>
          <button type="button" className="ghost" onClick={onOpenCloudSync}>
            <UploadIcon size={14} /> {t.openCloudSync}
          </button>
        </div>
        <p className="hint">{t.cloudSyncInSettings}</p>
        {preview && (
          <BackupRestoreDialog
            t={t}
            locale={locale}
            dateFormat={dateFormat}
            timeFormat={timeFormat}
            title={t.restoreBackup}
            preview={preview}
            understood={understood}
            onUnderstood={setUnderstood}
            busy={busy}
            onCancel={() => {
              setPreview(null);
              setUnderstood(false);
            }}
            onConfirm={() =>
              void run(async () => {
                const result = await api.importBackupFile(preview.path, preview.file_sha256);
                setPreview(null);
                setUnderstood(false);
                onImported();
                return `${t.restore}: ${t.safetyCopy} ${result.safety_backup_path}`;
              })
            }
          />
        )}
        <h3>{t.autoBackups}</h3>
        <ul className="rows compact-rows">
          {autoBackups.map((backup) => (
            <li key={backup.name}>
              <span>{backup.name}</span>
              <button
                type="button"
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
          {autoBackups.length === 0 && (
            <li>
              <EmptyState compact icon={<ShieldIcon size={18} />} title={t.autoBackups} text={t.noAutoBackupsYet} />
            </li>
          )}
        </ul>
        {autoPreview && (
          <BackupRestoreDialog
            t={t}
            locale={locale}
            dateFormat={dateFormat}
            timeFormat={timeFormat}
            title={t.restoreAutoBackup}
            preview={autoPreview}
            understood={autoUnderstood}
            onUnderstood={setAutoUnderstood}
            busy={busy}
            onCancel={() => {
              setAutoPreview(null);
              setAutoUnderstood(false);
            }}
            onConfirm={() =>
              void run(async () => {
                const name = autoPreview.path.split(/[\\/]/).pop() ?? "";
                const safety = await api.restoreAutoBackup(name, autoPreview.file_sha256);
                setAutoPreview(null);
                setAutoUnderstood(false);
                onImported();
                return `${t.restore}: ${t.safetyCopy} ${safety}`;
              })
            }
          />
        )}
      </div>
    </section>
  );
}
