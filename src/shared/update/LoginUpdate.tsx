import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isDesktop } from "../api/client";
import { formatCount, localizeDigits, type MessageKey } from "../i18n/messages";
import {
  AUTO_CHECK_KEY,
  SKIPPED_VERSION_KEY,
  autoCheckEnabled,
  progressPercent,
  shouldOfferUpdate,
  type UpdatePhase,
} from "./updateState";
import { ActionButton } from "../ui/ActionButton";

export function LoginUpdate({ t }: { t: Record<MessageKey, string> }) {
  const [version, setVersion] = useState("");
  const [phase, setPhase] = useState<UpdatePhase>("idle");
  const [update, setUpdate] = useState<Update | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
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
      setVersion(found.currentVersion);
      setUpdate(found);
      setPhase("available");
    } catch {
      setPhase(manual ? "error" : "idle");
    }
  }, []);

  useEffect(() => {
    if (isDesktop()) {
      void getVersion().then(setVersion).catch(() => undefined);
    }
    if (started.current) return;
    started.current = true;
    if (autoCheckEnabled(window.localStorage.getItem(AUTO_CHECK_KEY))) {
      const timer = window.setTimeout(() => void runCheck(false), 1200);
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
        if (event.event === "Started") total = event.data.contentLength ?? 0;
        else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          setPercent(progressPercent(downloaded, total));
        } else if (event.event === "Finished") setPhase("installing");
      });
      setPhase("ready");
    } catch {
      setPhase("error");
    }
  }

  const busy = phase === "checking" || phase === "downloading" || phase === "installing";
  return (
    <div className="login-update" aria-live="polite">
      {(phase === "available" || phase === "ready" || phase === "downloading" || phase === "installing") && (
        <div className="login-update-notice" role="status">
          <strong>
            {phase === "available" && update
              ? `${t.updateAvailable}: v${localizeDigits(update.version)}`
              : phase === "ready"
                ? t.updateReady
                : phase === "installing"
                  ? t.installingUpdate
                  : `${t.downloadingUpdate}${percent !== null ? ` ${formatCount(percent)}%` : ""}`}
          </strong>
          {phase === "available" && (
            <span className="login-update-actions">
              <ActionButton type="button" className="primary" onClick={() => void install()}>{t.updateNow}</ActionButton>
              <button type="button" className="ghost" onClick={() => setPhase("idle")}>{t.later}</button>
            </span>
          )}
          {phase === "ready" && (
            <span className="login-update-actions">
              <ActionButton type="button" className="primary" onClick={() => void relaunch()}>{t.restartNow}</ActionButton>
              <button type="button" className="ghost" onClick={() => setPhase("idle")}>{t.later}</button>
            </span>
          )}
        </div>
      )}
      <div className="login-version">
        <span>{version ? `v${localizeDigits(version)}` : ""}</span>
        <button type="button" className="ghost login-check" disabled={busy} onClick={() => void runCheck(true)}>
          {phase === "checking"
            ? t.checkingForUpdates
            : phase === "upToDate"
              ? t.upToDate
              : phase === "error"
                ? t.tryAgain
                : t.checkForUpdates}
        </button>
      </div>
      {phase === "error" && <span className="login-update-error">{t.updateCheckFailed}</span>}
    </div>
  );
}
