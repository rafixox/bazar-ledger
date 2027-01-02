import { useCallback, useEffect, useRef, useState } from "react";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isDesktop } from "../api/client";
import { formatCount, localizeDigits, type MessageKey } from "../i18n/messages";
import { Checkbox } from "../ui/Checkbox";
import {
  AUTO_CHECK_KEY,
  SKIPPED_VERSION_KEY,
  autoCheckEnabled,
  progressPercent,
  shouldOfferUpdate,
  type UpdatePhase,
} from "./updateState";
import { ActionButton } from "../ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  currentVersion: string;
  visible: boolean;
  onAvailableChange?: (available: boolean) => void;
}

export function UpdateSettings({ t, currentVersion, visible, onAvailableChange }: Props) {
  const [phase, setPhase] = useState<UpdatePhase>("idle");
  const [update, setUpdate] = useState<Update | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const [autoCheck, setAutoCheck] = useState(() =>
    autoCheckEnabled(window.localStorage.getItem(AUTO_CHECK_KEY)),
  );
  const started = useRef(false);

  const runCheck = useCallback(async (manual: boolean) => {
    if (!isDesktop()) return;
    setPhase("checking");
    try {
      const found = await check({ timeout: 30000 });
      if (!found) {
        setUpdate(null);
        setPhase("upToDate");
        return;
      }
      const skipped = window.localStorage.getItem(SKIPPED_VERSION_KEY);
      if (!shouldOfferUpdate(found.version, skipped, manual)) {
        setUpdate(null);
        setPhase("idle");
        return;
      }
      setUpdate(found);
      setPhase("available");
    } catch {
      setPhase(manual ? "error" : "idle");
    }
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (autoCheckEnabled(window.localStorage.getItem(AUTO_CHECK_KEY))) {
      const timer = window.setTimeout(() => void runCheck(false), 4000);
      return () => window.clearTimeout(timer);
    }
  }, [runCheck]);

  async function install() {
    if (!update) return;
    setPhase("downloading");
    setPercent(null);
    let downloaded = 0;
    let total = 0;
    try {
      await update.downloadAndInstall((event) => {
        if (event.event === "Started") {
          total = event.data.contentLength ?? 0;
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          setPercent(progressPercent(downloaded, total));
        } else if (event.event === "Finished") {
          setPhase("installing");
        }
      });
      setPhase("ready");
    } catch {
      setPhase("error");
    }
  }

  useEffect(() => {
    onAvailableChange?.(phase === "available" || phase === "ready");
  }, [phase, onAvailableChange]);

  const busy = phase === "checking" || phase === "downloading" || phase === "installing";

  if (!visible) return null;
  return (
    <div className="update-settings">
      <span className="field-label">{t.appUpdates}</span>
      <p className="update-status" role="status">
        {phase === "checking" && t.checkingForUpdates}
        {phase === "upToDate" && `${t.upToDate} (v${localizeDigits(currentVersion)})`}
        {phase === "idle" && `${t.currentVersion}: v${localizeDigits(currentVersion)}`}
        {phase === "error" && t.updateCheckFailed}
        {phase === "downloading" &&
          `${t.downloadingUpdate}${percent !== null ? ` ${formatCount(percent)}%` : ""}`}
        {phase === "installing" && t.installingUpdate}
        {phase === "ready" && t.updateReady}
        {phase === "available" &&
          update &&
          `${t.updateAvailable}: v${localizeDigits(update.version)} (${t.currentVersion}: v${localizeDigits(update.currentVersion)})`}
      </p>
      {phase === "available" && update?.body && (
        <p className="update-notes">{update.body}</p>
      )}
      {phase === "downloading" && percent !== null && (
        <div
          className="update-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={t.downloadingUpdate}
        >
          <span style={{ width: `${percent}%` }} />
        </div>
      )}
      {phase === "available" && update ? (
        <div className="update-actions">
          <ActionButton type="button" className="primary update-now" onClick={() => void install()}>
            {t.updateNow}
          </ActionButton>
          <button type="button" className="ghost" onClick={() => setPhase("idle")}>
            {t.later}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => {
              window.localStorage.setItem(SKIPPED_VERSION_KEY, update.version);
              setUpdate(null);
              setPhase("idle");
            }}
          >
            {t.skipThisVersion}
          </button>
        </div>
      ) : phase === "ready" ? (
        <div className="update-actions">
          <ActionButton type="button" className="primary update-now" onClick={() => void relaunch()}>
            {t.restartNow}
          </ActionButton>
          <button type="button" className="ghost" onClick={() => setPhase("idle")}>
            {t.later}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="ghost"
          disabled={busy}
          onClick={() => void runCheck(true)}
        >
          {phase === "error" ? t.tryAgain : t.checkForUpdates}
        </button>
      )}
      <Checkbox
        label={t.autoCheckUpdates}
        checked={autoCheck}
        onChange={(value) => {
          setAutoCheck(value);
          window.localStorage.setItem(AUTO_CHECK_KEY, value ? "on" : "off");
        }}
      />
    </div>
  );
}
