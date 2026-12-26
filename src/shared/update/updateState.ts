export type UpdatePhase =
  | "idle"
  | "checking"
  | "upToDate"
  | "available"
  | "downloading"
  | "installing"
  | "ready"
  | "error";

export const AUTO_CHECK_KEY = "bazar-ledger-update-auto-check";
export const SKIPPED_VERSION_KEY = "bazar-ledger-update-skipped-version";

export function autoCheckEnabled(stored: string | null): boolean {
  return stored !== "off";
}

export function shouldOfferUpdate(
  version: string,
  skippedVersion: string | null,
  manual: boolean,
): boolean {
  if (manual) return true;
  return skippedVersion !== version;
}

export function progressPercent(downloaded: number, total: number): number | null {
  if (!Number.isFinite(downloaded) || !Number.isFinite(total) || total <= 0) return null;
  return Math.min(100, Math.max(0, Math.round((downloaded / total) * 100)));
}
