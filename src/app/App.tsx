import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  api,
  isDesktop,
  type Dashboard,
  type Diagnostics,
  type Item,
  type Party,
  type PriceRule,
  type Sale,
  type Unit,
  type AuthStatus,
} from "../shared/api/client";
import {
  errorText,
  formatCount,
  formatMoney,
  localizeDigits,
  messages,
  setMoneyLocale,
  todayIso,
  type Locale,
} from "../shared/i18n/messages";
import { CustomTheme } from "../shared/theme/CustomTheme";
import { UpdateSettings } from "../shared/update/UpdateSettings";
import {
  applyTheme,
  storedCustomColor,
  storedTheme,
  type ThemePreference,
} from "../shared/theme/theme";
import { SaleEntry } from "../features/counter/SaleEntry";
import { LiveLedger } from "../features/ledger/LiveLedger";
import { MasterData } from "../features/master-data/MasterData";
import { Payments } from "../features/payments/Payments";
import { Reports } from "../features/reports/Reports";
import { BackupRestore } from "../features/backup/BackupRestore";
import { CreateCredentials } from "../shared/auth/CreateCredentials";
import { ConfirmDialog } from "../shared/ui/ConfirmDialog";
import { PartyProfile } from "../features/profile/PartyProfile";
import { AuthGate } from "../features/auth/AuthGate";
import { SyncSettings } from "../features/sync/SyncSettings";
import { TextField } from "../shared/validation/Field";
import { optionalPhone } from "../shared/validation/validation";
import { DatePicker } from "../shared/ui/DatePicker";
import { useModalFocus } from "../shared/ui/useModalFocus";
import {
  DATE_FORMAT_OPTIONS,
  formatBusinessDateTime,
  formatDisplayDateTime,
  formatDisplayDate,
  storedDateFormat,
  storedTimeFormat,
  storeDateFormat,
  storeTimeFormat,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../shared/date/dateFormat";
import { SearchableSelect } from "../shared/ui/SearchableSelect";
import {
  BookIcon,
  ChartIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  LogoMark,
  MaximizeIcon,
  MenuIcon,
  RestoreIcon,
  ScaleIcon,
  KeyboardIcon,
  SettingsIcon,
  ShieldIcon,
  StoreIcon,
  DownloadIcon,
  UploadIcon,
  WalletIcon,
  XIcon,
} from "../shared/ui/icons";
import type { PartyKind } from "../shared/api/client";

type View = "counter" | "master" | "payments" | "reports" | "backup";
type PanelMode = "split" | "counter" | "ledger";
type Density = "comfortable" | "compact";
type TextSize = "small" | "default" | "large" | "extra-large";
const TEXT_SCALES: Record<TextSize, number> = {
  small: 0.9,
  default: 1,
  large: 1.15,
  "extra-large": 1.3,
};
function storedTextSize(): TextSize {
  const value = localStorage.getItem("bazar-ledger-text-size");
  return value === "small" || value === "large" || value === "extra-large" ? value : "default";
}

const DEFAULT_RATIO = 42;
const MIN_RATIO = 25;
const MAX_RATIO = 70;

function storedLayout(): { ratio: number; mode: PanelMode } {
  try {
    const parsed = JSON.parse(localStorage.getItem("bazar-ledger-counter-layout") ?? "{}") as {
      ratio?: unknown;
      mode?: unknown;
    };
    const ratio =
      typeof parsed.ratio === "number" && Number.isFinite(parsed.ratio)
        ? Math.min(MAX_RATIO, Math.max(MIN_RATIO, Math.round(parsed.ratio)))
        : DEFAULT_RATIO;
    const mode =
      parsed.mode === "counter" || parsed.mode === "ledger" ? parsed.mode : "split";
    return { ratio, mode };
  } catch {
    return { ratio: DEFAULT_RATIO, mode: "split" };
  }
}

export function App() {
  const [view, setView] = useState<View>("counter");
  const firstViewRef = useRef(true);
  useEffect(() => {
    if (firstViewRef.current) { firstViewRef.current = false; return; }
    document.querySelector<HTMLElement>("main h2, main h3")?.focus?.();
    const heading = document.querySelector<HTMLElement>("main h2, main h3");
    if (heading) { heading.tabIndex = -1; heading.focus(); }
  }, [view]);
  const [locale, setLocale] = useState<Locale>(
    () => (localStorage.getItem("bazar-ledger-locale") === "bn" ? "bn" : "en"),
  );
  const [theme, setTheme] = useState<ThemePreference>(storedTheme);
  const [dateFormat, setDateFormat] = useState<DateFormatPreference>(storedDateFormat);
  const [timeFormat, setTimeFormat] = useState<TimeFormatPreference>(storedTimeFormat);
  const [customColor, setCustomColor] = useState<string | null>(storedCustomColor);
  const [date, setDate] = useState(todayIso());
  const [farmers, setFarmers] = useState<Party[]>([]);
  const [wholesalers, setWholesalers] = useState<Party[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [priceRules, setPriceRules] = useState<PriceRule[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [copyFallback, setCopyFallback] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean; action?: { label: string; run: () => void } | undefined } | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const dateBeforeEditRef = useRef<string | null>(null);
  const [layout, setLayout] = useState(storedLayout);
  const [density, setDensity] = useState<Density>(() =>
    localStorage.getItem("bazar-ledger-density") === "compact" ? "compact" : "comfortable",
  );
  const [textSize, setTextSize] = useState<TextSize>(storedTextSize);
  const [drawerOpen, setDrawerOpen] = useState(
    () => localStorage.getItem("bazar-ledger-drawer") !== "collapsed",
  );
  const [enrollKind, setEnrollKind] = useState<PartyKind>("farmer");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmDiscardSettings, setConfirmDiscardSettings] = useState(false);
  const settingsPanelRef = useModalFocus<HTMLDivElement>(() => requestCloseSettingsRef.current(), settingsOpen);
  const requestCloseSettingsRef = useRef(() => setSettingsOpen(false));
  const [settingsTab, setSettingsTab] = useState<"appearance" | "store" | "security" | "sync" | "updates" | "shortcuts">("appearance");
  const [showSettingsPassword, setShowSettingsPassword] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [unlocked, setUnlocked] = useState(!isDesktop());
  const [authChecked, setAuthChecked] = useState(!isDesktop());
  const [storeDraft, setStoreDraft] = useState({ store_name: "", owner_name: "", phone: "", address: "" });
  const [passwordDraft, setPasswordDraft] = useState({ current: "", next: "", confirm: "" });
  const [settingsError, setSettingsError] = useState("");
  const [storePhoneTouched, setStorePhoneTouched] = useState(false);
  const [updateWaiting, setUpdateWaiting] = useState(false);
  const [loginPromptDismissed, setLoginPromptDismissed] = useState(false);
  const [credentialsJustCreated, setCredentialsJustCreated] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [profileReturn, setProfileReturn] = useState<View>("counter");
  const [paymentTarget, setPaymentTarget] = useState<{ id: string; kind: PartyKind; nonce: number } | null>(null);
  const openProfile = useCallback(
    (partyId: string) => {
      setProfileReturn((current) => (profileId ? current : view));
      setProfileId(partyId);
    },
    [profileId, view],
  );
  const counterLayoutRef = useRef<HTMLDivElement>(null);
  const t = useMemo(() => messages(locale), [locale]);

  useEffect(() => {
    localStorage.setItem("bazar-ledger-counter-layout", JSON.stringify(layout));
  }, [layout]);

  useEffect(() => {
    localStorage.setItem("bazar-ledger-drawer", drawerOpen ? "expanded" : "collapsed");
  }, [drawerOpen]);

  useEffect(() => {
    localStorage.setItem("bazar-ledger-density", density);
  }, [density]);

  useEffect(() => {
    localStorage.setItem("bazar-ledger-text-size", textSize);
    // Root-level so portal popovers outside the shell scale too.
    document.documentElement.style.setProperty("--font-scale", String(TEXT_SCALES[textSize]));
  }, [textSize]);

  const setRatio = useCallback((ratio: number) => {
    setLayout((current) => ({
      ...current,
      mode: "split",
      ratio: Math.min(MAX_RATIO, Math.max(MIN_RATIO, Math.round(ratio))),
    }));
  }, []);

  const panelButton = (panel: "counter" | "ledger") => {
    const maximized = layout.mode === panel;
    return (
      <button
        type="button"
        className="ghost icon-action"
        aria-label={maximized ? t.restorePanel : t.maximize}
        title={maximized ? t.restorePanel : t.maximize}
        onClick={() =>
          setLayout((current) => ({ ...current, mode: maximized ? "split" : panel }))
        }
      >
        {maximized ? <RestoreIcon /> : <MaximizeIcon />}
      </button>
    );
  };

  const notify = useCallback((text: string, error = false, action?: { label: string; run: () => void }) => {
    setNotice({ text, error, action });
  }, []);

  useEffect(() => {
    const onCopyFallback = (event: Event) => {
      setCopyFallback((event as CustomEvent<string>).detail);
    };
    window.addEventListener("bazar-copy-fallback", onCopyFallback);
    return () => window.removeEventListener("bazar-copy-fallback", onCopyFallback);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(
      () => setNotice(null),
      notice.error ? 12000 : 5000,
    );
    return () => window.clearTimeout(timer);
  }, [notice]);

  const autoDateRef = useRef(todayIso());
  useEffect(() => {
    const timer = window.setInterval(() => {
      const today = todayIso();
      if (today !== autoDateRef.current) {
        setDate((current) => (current === autoDateRef.current ? today : current));
        autoDateRef.current = today;
      }
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshSeq = useRef(0);
  const refresh = useCallback(async () => {
    if (!isDesktop() || !unlocked) return;
    const seq = ++refreshSeq.current;
    const results = await Promise.allSettled([
      api.listParties("farmer", ""),
      api.listParties("wholesaler", ""),
      api.listItems(""),
      api.listUnits(),
      api.listPriceRules(),
      api.dashboard(date),
      api.diagnostics(),
    ]);
    if (refreshSeq.current !== seq) return;
    const [farmersR, wholesalersR, itemsR, unitsR, rulesR, dashboardR, diagnosticsR] =
      results;
    if (farmersR.status === "fulfilled") setFarmers(farmersR.value);
    if (wholesalersR.status === "fulfilled") setWholesalers(wholesalersR.value);
    if (itemsR.status === "fulfilled") setItems(itemsR.value);
    if (unitsR.status === "fulfilled") setUnits(unitsR.value);
    if (rulesR.status === "fulfilled") setPriceRules(rulesR.value);
    if (dashboardR.status === "fulfilled") setDashboard(dashboardR.value);
    if (diagnosticsR.status === "fulfilled") setDiagnostics(diagnosticsR.value);
    setRefreshKey((key) => key + 1);
    const failed = results.find((result) => result.status === "rejected");
    if (failed && failed.status === "rejected") {
      notify(errorText(failed.reason, messages(locale)), true);
    }
  }, [date, locale, notify, unlocked]);

  useEffect(() => {
    applyTheme(theme, customColor);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      if (theme === "system") applyTheme("system", customColor);
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme, customColor]);

  useEffect(() => {
    storeDateFormat(dateFormat);
  }, [dateFormat]);

  useEffect(() => {
    storeTimeFormat(timeFormat);
  }, [timeFormat]);

  useEffect(() => {
    localStorage.setItem("bazar-ledger-locale", locale);
    document.documentElement.lang = locale;
    setMoneyLocale(locale);
  }, [locale]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!isDesktop()) return;
    void api.authStatus()
      .then((status) => {
        setAuthStatus(status);
        if (status.unlocked) setUnlocked(true);
      })
      .catch(() => setAuthStatus({ setup_complete: false, has_credentials: true, store: null, username: null, auto_lock_minutes: 0, session_expires_at: null, session_expired: false, unlocked: false }))
      .finally(() => setAuthChecked(true));
  }, []);

  // Manual Lock now revokes the 7-day token; auto-lock only locks the screen.
  const lockNow = useCallback(async (revoke = true) => {
    if (isDesktop()) {
      try { await api.lockApp(revoke); } catch { /* local lock still applies */ }
      try { setAuthStatus(await api.authStatus()); } catch { /* keep last status */ }
    }
    setSettingsOpen(false);
    setProfileId(null);
    setUnlocked(false);
  }, []);

  const handleImported = useCallback(async () => {
    setEditingSale(null);
    setProfileId(null);
    if (!isDesktop()) return;
    try {
      const status = await api.authStatus();
      setAuthStatus(status);
      if (status.has_credentials) {
        setUnlocked(false);
      } else {
        setUnlocked(true);
        setLoginPromptDismissed(false);
        await refresh();
      }
    } catch {
      void lockNow();
    }
  }, [lockNow, refresh]);

  useEffect(() => {
    const minutes = authStatus?.has_credentials ? authStatus.auto_lock_minutes : 0;
    if (!unlocked || minutes <= 0) return;
    let timer = window.setTimeout(() => void lockNow(false), minutes * 60000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void lockNow(false), minutes * 60000);
    };
    const events = ["pointerdown", "keydown"] as const;
    events.forEach((event) => window.addEventListener(event, reset));
    return () => {
      window.clearTimeout(timer);
      events.forEach((event) => window.removeEventListener(event, reset));
    };
  }, [unlocked, authStatus?.auto_lock_minutes, authStatus?.has_credentials, lockNow]);

  // Automatic cloud upload (owner's own account; off by default).
  useEffect(() => {
    if (!unlocked || !isDesktop()) return;
    let ticks = 0;
    const timer = window.setInterval(() => {
      ticks += 1;
      void api.syncStatus().then((config) => {
        if (!config.provider || config.encrypt) return;
        const due =
          config.auto_mode === "15m" || (config.auto_mode === "1h" && ticks % 4 === 0);
        if (due) void api.syncUpload(null).catch(() => undefined);
      }).catch(() => undefined);
    }, 15 * 60 * 1000);
    const onClose = () => {
      void api.syncStatus().then((config) => {
        if (config.provider && config.auto_mode === "close" && !config.encrypt) {
          void api.syncUpload(null).catch(() => undefined);
        }
      }).catch(() => undefined);
    };
    window.addEventListener("beforeunload", onClose);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("beforeunload", onClose);
    };
  }, [unlocked]);

  useEffect(() => {
    if (settingsOpen) {
      setStoreDraft({
        store_name: authStatus?.store?.store_name ?? "",
        owner_name: authStatus?.store?.owner_name ?? "",
        phone: authStatus?.store?.phone ?? "",
        address: authStatus?.store?.address ?? "",
      });
      setPasswordDraft({ current: "", next: "", confirm: "" });
      setSettingsError("");
    }
  }, [settingsOpen, authStatus]);




  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        layout.mode !== "split" &&
        !document.querySelector(".picker-popover")
      ) {
        setLayout((current) => ({ ...current, mode: "split" }));
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
        event.preventDefault();
        setDrawerOpen((open) => !open);
        return;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [layout.mode]);

  const nav: Array<{
    key: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    current?: boolean;
    onClick: () => void;
  }> = [
    {
      key: "counter", label: t.counter, icon: <ScaleIcon size={18} />,
      active: view === "counter", current: view === "counter" && !profileId,
      onClick: () => { setProfileId(null); setView("counter"); },
    },
    {
      key: "payments", label: t.payments, icon: <WalletIcon size={18} />,
      active: view === "payments", current: view === "payments" && !profileId,
      onClick: () => { setProfileId(null); setView("payments"); },
    },
    {
      key: "master", label: t.masterData, icon: <BookIcon size={18} />,
      active: view === "master", current: view === "master" && !profileId,
      onClick: () => { setProfileId(null); setView("master"); },
    },
    {
      key: "reports", label: t.reports, icon: <ChartIcon size={18} />,
      active: view === "reports", current: view === "reports" && !profileId,
      onClick: () => { setProfileId(null); setView("reports"); },
    },
    {
      key: "backup", label: t.backupRestore, icon: <ShieldIcon size={18} />,
      active: view === "backup", current: view === "backup" && !profileId,
      onClick: () => { setProfileId(null); setView("backup"); },
    },
  ];
  const profileParty = profileId
    ? [...farmers, ...wholesalers].find((party) => party.id === profileId)
    : undefined;
  const settingsDirty =
    settingsOpen &&
    ((authStatus?.store
      ? storeDraft.store_name !== authStatus.store.store_name ||
        storeDraft.owner_name !== authStatus.store.owner_name ||
        storeDraft.phone !== (authStatus.store.phone ?? "") ||
        storeDraft.address !== (authStatus.store.address ?? "")
      : Boolean(storeDraft.store_name || storeDraft.owner_name || storeDraft.phone || storeDraft.address)) ||
      Boolean(passwordDraft.current || passwordDraft.next || passwordDraft.confirm));
  const requestCloseSettings = () => {
    if (settingsDirty) setConfirmDiscardSettings(true);
    else setSettingsOpen(false);
  };

  requestCloseSettingsRef.current = requestCloseSettings;


  const viewTitle = profileId
    ? profileParty?.kind === "wholesaler"
      ? t.wholesalerProfile
      : t.farmerProfile
    : view === "counter"
      ? t.counter
      : view === "master"
        ? t.masterData
        : view === "payments"
          ? t.payments
          : view === "backup"
            ? t.backupRestore
            : t.reports;

  if (isDesktop() && authChecked && !unlocked) {
    return (
      <div className={`shell density-${density} text-${textSize}`}>
        <AuthGate
          t={t}
          locale={locale}
          status={authStatus ?? { setup_complete: false, has_credentials: true, store: null, username: null, auto_lock_minutes: 0, session_expires_at: null, session_expired: false, unlocked: false }}
          date={date}
          dateFormat={dateFormat}
          theme={theme}
          onLocaleChange={setLocale}
          onThemeChange={setTheme}
          onDateChange={setDate}
          onUnlocked={(status) => { setAuthStatus(status); setUnlocked(true); setLoginPromptDismissed(false); }}
          onAuthStatusChange={setAuthStatus}
        />
      </div>
    );
  }
  if (isDesktop() && !authChecked) {
    return <div className={`shell density-${density} text-${textSize}`}><div className="auth-shell"><p>{t.appName}</p></div></div>;
  }

  return (
    <div className={`shell density-${density} text-${textSize}`}>
      <aside className={drawerOpen ? "drawer" : "drawer collapsed"} aria-label={t.settings}>
        <div className="brand">
          <span title={authStatus?.store?.store_name ?? t.appName}><LogoMark size={drawerOpen ? 32 : 30} /></span>
          {drawerOpen && (
            <div className="brand-store">
              <h1>{authStatus?.store?.store_name ?? t.appName}</h1>
              {(authStatus?.store?.owner_name || authStatus?.username) && (
                <span className="brand-operator">{authStatus.store?.owner_name || authStatus.username}</span>
              )}
            </div>
          )}
          <button
            type="button"
            className="ghost icon-action drawer-toggle"
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? t.collapseMenu : t.expandMenu}
            title={`${drawerOpen ? t.collapseMenu : t.expandMenu} (Ctrl+B)`}
            onClick={() => setDrawerOpen(!drawerOpen)}
          >
            {drawerOpen ? <ChevronLeftIcon /> : <ChevronRightIcon />}
          </button>
        </div>
        <nav aria-label="Primary">
          {nav.map((item) => (
            <div key={item.key} className="nav-entry">
            <button
              className={item.active ? "nav active" : "nav"}
              aria-current={item.current ? "page" : undefined}
              aria-label={item.label}
              title={item.label}
              onClick={item.onClick}
            >
              {item.icon}
              {drawerOpen && (
                <span className="nav-label">{item.label}</span>
              )}
            </button>
            </div>
          ))}
        </nav>
        {drawerOpen ? (
          <div className="drawer-settings">
            <DatePicker label={t.date} value={date} onChange={setDate} locale={locale} dateFormat={dateFormat} todayLabel={t.today} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
            <button
              type="button"
              className="ghost drawer-settings-button"
              aria-haspopup="dialog"
              title={t.settings}
              aria-label={t.settings}
              onClick={() => setSettingsOpen(true)}
            >
              <SettingsIcon size={15} /> {t.settings}{updateWaiting && <span className="update-badge" title={t.updateWaiting} aria-label={t.updateWaiting}>{formatCount(1)}</span>}
            </button>
            {isDesktop() && authStatus?.has_credentials && (
              <button type="button" className="ghost drawer-settings-button" title={t.lockNow} aria-label={t.lockNow} onClick={() => void lockNow()}>
                <ShieldIcon size={15} /> {t.lockNow}
              </button>
            )}
            <p className="drawer-status">
              <span
                className={`status-dot ${diagnostics ? (diagnostics.database_healthy ? "ok" : "bad") : "unknown"}`}
                aria-hidden="true"
              />
              {t.database}: {diagnostics ? (diagnostics.database_healthy ? t.healthy : t.unavailable) : t.unavailable} · v{localizeDigits(diagnostics?.app_version ?? "0.2.3")}
            </p>
          </div>
        ) : (
          <div className="drawer-rail-foot">
            <button
              type="button"
              className="nav"
              title={updateWaiting ? `${t.settings}: ${t.updateWaiting}` : t.settings}
              aria-label={updateWaiting ? `${t.settings}: ${t.updateWaiting}` : t.settings}
              aria-haspopup="dialog"
              onClick={() => setSettingsOpen(true)}
            >
              <SettingsIcon />
            </button>
            <span
              className={`status-dot ${diagnostics ? (diagnostics.database_healthy ? "ok" : "bad") : "unknown"}`}
              role="img"
              title={`${t.database}: ${diagnostics ? (diagnostics.database_healthy ? t.healthy : t.unavailable) : t.unavailable} · v${localizeDigits(diagnostics?.app_version ?? "0.2.3")}`}
              aria-label={`${t.database}: ${diagnostics ? (diagnostics.database_healthy ? t.healthy : t.unavailable) : t.unavailable}`}
            />
          </div>
        )}
      </aside>
      <div className="content">
        <div className="topbar">
          <button
            type="button"
            className="ghost icon-action"
            aria-expanded={drawerOpen}
            aria-label={drawerOpen ? t.collapseMenu : t.expandMenu}
            title={`${drawerOpen ? t.collapseMenu : t.expandMenu} (Ctrl+B)`}
            onClick={() => setDrawerOpen(!drawerOpen)}
          >
            <MenuIcon />
          </button>
          <strong>{viewTitle}</strong>
          {authStatus?.store?.store_name && (
            <span className="topbar-store">{authStatus.store.store_name}</span>
          )}
          <span className="topbar-date">
            {t.date}: {formatDisplayDate(date, locale, dateFormat)}
          </span>
        </div>

      {!isDesktop() && <div className="notice error" role="alert">{t.desktopRequired}</div>}
      {notice && (
        <div className={notice.error ? "notice error" : "notice"} role={notice.error ? "alert" : "status"}>
          <span className="notice-icon" aria-hidden="true">{notice.error ? "!" : "✓"}</span>
          <span className="notice-text">{notice.text}</span>
          {notice.action && (
            <button type="button" className="notice-action" onClick={() => { notice.action?.run(); setNotice(null); }}>
              {notice.action.label}
            </button>
          )}
          <button type="button" className="notice-close" aria-label={t.dismiss} title={t.dismiss} onClick={() => setNotice(null)}>
            <XIcon size={13} />
          </button>
        </div>
      )}

      {confirmDiscardSettings && (
        <ConfirmDialog
          t={t}
          title={t.discardChanges}
          body={t.discardChanges}
          confirmLabel={t.discard}
          onCancel={() => setConfirmDiscardSettings(false)}
          onConfirm={() => {
            setConfirmDiscardSettings(false);
            setSettingsOpen(false);
          }}
        />
      )}
      {copyFallback !== null && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setCopyFallback(null)}>
          <div className="modal-panel" role="dialog" aria-modal="true" aria-label={t.copyFailed}>
            <h3>{t.copyFailed}</h3>
            <textarea className="copy-fallback" readOnly value={copyFallback} rows={10} autoFocus onFocus={(event) => event.target.select()} />
            <div className="dialog-actions">
              <button type="button" className="primary" onClick={() => setCopyFallback(null)}>{t.cancel}</button>
            </div>
          </div>
        </div>
      )}
      {isDesktop() && authStatus && !authStatus.has_credentials && !loginPromptDismissed && (
        <div className="login-prompt" role="status">
          <div>
            <strong>{t.createLoginTitle}</strong>
            <p>{t.createLoginHint}</p>
          </div>
          <button
            type="button"
            className="primary"
            onClick={() => {
              setSettingsTab("security");
              setSettingsOpen(true);
            }}
          >
            {t.createLogin}
          </button>
          <button type="button" className="ghost" onClick={() => setLoginPromptDismissed(true)}>
            {t.createLoginLater}
          </button>
        </div>
      )}
      <main>
        {profileId && (
          <PartyProfile
            key={profileId}
            t={t}
            locale={locale}
            partyId={profileId}
            date={date}
            dateFormat={dateFormat}
            timeFormat={timeFormat}
            sameKindParties={profileParty?.kind === "wholesaler" ? wholesalers : farmers}
            store={authStatus?.store}
            onBack={() => {
              setProfileId(null);
              setView(profileReturn);
            }}
            onOpenProfile={openProfile}
            onChanged={refresh}
            notify={notify}
          />
        )}
        <div hidden={Boolean(profileId) || view !== "counter"}>
          <div className={`counter-layout mode-${layout.mode}`} ref={counterLayoutRef}>
            <div
              className="panel-slot counter-slot"
              style={layout.mode === "split" ? { flexBasis: `calc(${layout.ratio}% - 5px)` } : undefined}
            >
              <SaleEntry
                t={t}
                locale={locale}
                dateFormat={dateFormat}
                date={date}
                farmers={farmers}
                wholesalers={wholesalers}
                items={items}
                units={units}
                onSaved={refresh}
                notify={notify}
                editing={editingSale}
                onCancelEdit={() => {
                  setEditingSale(null);
                  if (dateBeforeEditRef.current) {
                    setDate(dateBeforeEditRef.current);
                    dateBeforeEditRef.current = null;
                  }
                }}
                headerAction={panelButton("counter")}
              />
            </div>
            {layout.mode === "split" ? (
              <div
                className="split-divider"
                role="separator"
                aria-orientation="vertical"
                aria-label={t.resizePanels}
                aria-valuemin={MIN_RATIO}
                aria-valuemax={MAX_RATIO}
                aria-valuenow={layout.ratio}
                aria-valuetext={`${formatCount(layout.ratio)}% ${t.counter}`}
                tabIndex={0}
                title={t.resizePanels}
                onDoubleClick={() => setRatio(DEFAULT_RATIO)}
                onKeyDown={(event) => {
                  const step = event.shiftKey ? 10 : 2;
                  if (event.key === "ArrowLeft") { event.preventDefault(); setRatio(layout.ratio - step); }
                  else if (event.key === "ArrowRight") { event.preventDefault(); setRatio(layout.ratio + step); }
                  else if (event.key === "Home") { event.preventDefault(); setRatio(MIN_RATIO); }
                  else if (event.key === "End") { event.preventDefault(); setRatio(MAX_RATIO); }
                  else if (event.key === "1") setRatio(33);
                  else if (event.key === "2") setRatio(DEFAULT_RATIO);
                  else if (event.key === "3") setRatio(58);
                }}
                onPointerDown={(event) => {
                  const container = counterLayoutRef.current;
                  if (!container) return;
                  event.preventDefault();
                  const target = event.currentTarget;
                  target.setPointerCapture(event.pointerId);
                  const move = (moveEvent: PointerEvent) => {
                    const rect = container.getBoundingClientRect();
                    if (rect.width > 0) setRatio(((moveEvent.clientX - rect.left) / rect.width) * 100);
                  };
                  const up = () => {
                    target.removeEventListener("pointermove", move);
                    target.removeEventListener("pointerup", up);
                  };
                  target.addEventListener("pointermove", move);
                  target.addEventListener("pointerup", up);
                }}
              >
                <span className="split-grip" aria-hidden="true" />
              </div>
            ) : (
              <button
                type="button"
                className="restore-rail"
                aria-label={`${layout.mode === "counter" ? t.liveLedger : t.counter}: ${t.restorePanel}`}
                title={t.restorePanel}
                onClick={() => setLayout((current) => ({ ...current, mode: "split" }))}
              >
                <span>{layout.mode === "counter" ? t.liveLedger : t.counter}</span>
              </button>
            )}
            <div className="panel-slot ledger-slot">
              <LiveLedger
                t={t}
                locale={locale}
                dateFormat={dateFormat}
                timeFormat={timeFormat}
                refreshKey={refreshKey}
                store={authStatus?.store}
                onChanged={refresh}
                notify={notify}
                onEdit={(sale) => {
                  dateBeforeEditRef.current = date;
                  setEditingSale(sale);
                  setDate(sale.business_date);
                }}
                onOpenProfile={openProfile}
                headerAction={panelButton("ledger")}
              />
            </div>
          </div>
        </div>
        <div hidden={Boolean(profileId) || view !== "master"}>
          <MasterData
            t={t}
            locale={locale}
            dateFormat={dateFormat}
            date={date}
            farmers={farmers}
            wholesalers={wholesalers}
            items={items}
            units={units}
            priceRules={priceRules}
            refreshKey={refreshKey}
            onChanged={refresh}
            notify={notify}
            partyKind={enrollKind}
            onPartyKindChange={setEnrollKind}
            onOpenProfile={openProfile}
          />
        </div>
        <div hidden={Boolean(profileId) || view !== "payments"}>
          <Payments
            t={t}
            locale={locale}
            dateFormat={dateFormat}
            timeFormat={timeFormat}
            date={date}
            farmers={farmers}
            wholesalers={wholesalers}
            refreshKey={refreshKey}
            initialParty={paymentTarget}
            store={authStatus?.store}
            onOpenProfile={openProfile}
            onChanged={refresh}
            notify={notify}
          />
        </div>
        <div hidden={Boolean(profileId) || view !== "reports"}>
          <Reports
            t={t}
            locale={locale}
            dateFormat={dateFormat}
            timeFormat={timeFormat}
            date={date}
            dashboard={dashboard}
            diagnostics={diagnostics}
            parties={[...farmers, ...wholesalers]}
            refreshKey={refreshKey}
            store={authStatus?.store}
            onOpenProfile={openProfile}
            onRecordMoney={(partyId, kind) => {
              setPaymentTarget({ id: partyId, kind, nonce: Date.now() });
              setProfileId(null);
              setView("payments");
            }}
            onChanged={refresh}
            notify={notify}
          />
        </div>
        <div hidden={Boolean(profileId) || view !== "backup"}>
          <BackupRestore
            t={t}
            locale={locale}
            dateFormat={dateFormat}
            timeFormat={timeFormat}
            diagnostics={diagnostics}
            refreshKey={refreshKey}
            onChanged={refresh}
            onImported={() => void handleImported()}
            onOpenCloudSync={() => {
              setSettingsTab("sync");
              setSettingsOpen(true);
            }}
            notify={notify}
          />
        </div>
      </main>

      {view !== "reports" && view !== "backup" && (
      <footer>
        <span>{t.turnover}: <strong>{formatMoney(dashboard?.turnover)}</strong></span>
        <span>{t.received}: <strong>{formatMoney(dashboard?.received)}</strong></span>
        <span>{t.paid}: <strong>{formatMoney(dashboard?.paid)}</strong></span>
        <span>{t.farmerPayable}: <strong className="farmer-amount">{formatMoney(dashboard?.farmer_payable)}</strong></span>
        <span>{t.wholesalerOutstanding}: <strong className="wholesaler-amount">{formatMoney(dashboard?.wholesaler_outstanding)}</strong></span>
      </footer>
      )}
      </div>

      {(
        <div hidden={!settingsOpen} className="modal-backdrop" role="presentation" onClick={requestCloseSettings}>
          <div
            ref={settingsPanelRef}
            tabIndex={-1}
            className="modal-panel settings-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t.settings}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") requestCloseSettings();
            }}
          >
            <div className="panel-head">
              <h2>{t.settings}</h2>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                title={t.cancel}
                onClick={requestCloseSettings}
              >
                <XIcon />
              </button>
            </div>
            <div
              className="settings-tabs"
              role="tablist"
              aria-label={t.settings}
              onKeyDown={(event) => {
                const tabs = ["appearance", "store", "security", "sync", "updates", "shortcuts"] as const;
                const index = tabs.indexOf(settingsTab);
                let next: number | null = null;
                if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
                if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
                if (event.key === "Home") next = 0;
                if (event.key === "End") next = tabs.length - 1;
                if (next !== null) {
                  event.preventDefault();
                  const value = tabs[next];
                  if (value) {
                    setSettingsTab(value);
                    document.getElementById(`settings-tab-${value}`)?.focus();
                  }
                }
              }}
            >
              {([
                ["appearance", t.appearance, <SettingsIcon key="i" size={15} />],
                ["store", t.storeProfile, <StoreIcon key="i" size={15} />],
                ["security", t.security, <ShieldIcon key="i" size={15} />],
                ["sync", t.syncTab, <UploadIcon key="i" size={15} />],
                ["updates", t.appUpdates, <DownloadIcon key="i" size={15} />],
                ["shortcuts", t.keyboardShortcuts, <KeyboardIcon key="i" size={15} />],
              ] as const).map(([value, label, icon]) => (
                <button
                  key={value}
                  id={`settings-tab-${value}`}
                  type="button"
                  role="tab"
                  aria-selected={settingsTab === value}
                  aria-controls={`settings-panel-${value}`}
                  tabIndex={settingsTab === value ? 0 : -1}
                  className={settingsTab === value ? "settings-tab active" : "settings-tab"}
                  onClick={() => setSettingsTab(value)}
                >
                  {icon}
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <div className="settings-dialog-body">
              {settingsTab === "appearance" && (
                <section className="settings-panel settings-two-col" id="settings-panel-appearance" role="tabpanel" aria-labelledby="settings-tab-appearance">
            <SearchableSelect
              label={t.language}
              value={locale}
              searchable={false}
              options={[
                { value: "en", label: "English" },
                { value: "bn", label: "বাংলা" },
              ]}
              onChange={(value) => setLocale(value as Locale)}
            />
            <SearchableSelect
              label={t.theme}
              value={theme}
              searchable={false}
              options={[
                { value: "system", label: t.system },
                { value: "light", label: t.light },
                { value: "dark", label: t.dark },
              ]}
              onChange={(value) => setTheme(value as ThemePreference)}
            />
            <SearchableSelect
              label={t.dateFormat}
              value={dateFormat}
              searchable={false}
              options={DATE_FORMAT_OPTIONS.map((option) => ({
                value: option.value,
                label: formatDisplayDate(date, locale, option.value),
                subtitle: localizeDigits(option.pattern),
              }))}
              onChange={(value) => setDateFormat(value as DateFormatPreference)}
            />
            <p className="hint date-format-preview">
              {t.dateFormatPreview}: {formatDisplayDate(date, locale, dateFormat)}
            </p>
            <SearchableSelect
              label={t.timeFormat}
              value={timeFormat}
              searchable={false}
              options={[
                { value: "12h", label: t.time12, subtitle: localizeDigits("9:41 AM") },
                { value: "24h", label: t.time24, subtitle: localizeDigits("21:41") },
              ]}
              onChange={(value) => setTimeFormat(value as TimeFormatPreference)}
            />
            <p className="hint date-format-preview">
              {t.dateFormatPreview}:{" "}
              {formatBusinessDateTime(date, new Date().toISOString(), locale, dateFormat, timeFormat)}
            </p>
            <SearchableSelect
              label={t.textSize}
              value={textSize}
              searchable={false}
              options={[
                { value: "small", label: t.textSmall },
                { value: "default", label: t.textDefault },
                { value: "large", label: t.textLarge },
                { value: "extra-large", label: t.textExtraLarge },
              ]}
              onChange={(value) => setTextSize(value as TextSize)}
            />
            <CustomTheme t={t} customColor={customColor} onApply={setCustomColor} modeLabel={theme === "system" ? t.system : theme === "dark" ? t.dark : t.light} />
            <button
              type="button"
              className="ghost density-toggle"
              aria-label={`${t.density}: ${density === "compact" ? t.compact : t.comfortable}`}
              title={t.density}
              onClick={() => setDensity(density === "compact" ? "comfortable" : "compact")}
            >
              {t.density}: {density === "compact" ? t.compact : t.comfortable}
            </button>
                </section>
              )}
              {settingsTab === "store" && isDesktop() && (
                <section className="settings-panel" id="settings-panel-store" role="tabpanel" aria-labelledby="settings-tab-store">
                  <div className="store-identity-preview" aria-label={t.storePreview}>
                    <StoreIcon size={20} />
                    <div>
                      <strong>{storeDraft.store_name.trim() || t.storeName}</strong>
                      <span>{[storeDraft.owner_name.trim(), localizeDigits(storeDraft.phone.trim())].filter(Boolean).join(" · ") || t.storePreview}</span>
                    </div>
                  </div>
              <TextField label={t.storeName} field="storeName" required value={storeDraft.store_name} onChange={(v) => setStoreDraft({ ...storeDraft, store_name: v })} />
              <TextField label={t.ownerName} field="ownerName" value={storeDraft.owner_name} onChange={(v) => setStoreDraft({ ...storeDraft, owner_name: v })} />
              <TextField label={t.storePhone} field="storePhone" inputMode="tel" numeric="phone" value={storeDraft.phone} error={storePhoneTouched ? (() => { const key = optionalPhone(storeDraft.phone); return key ? t[key] : undefined; })() : undefined} onBlur={() => setStorePhoneTouched(true)} onChange={(v) => setStoreDraft({ ...storeDraft, phone: v })} />
              <TextField label={t.storeAddress} field="storeAddress" value={storeDraft.address} onChange={(v) => setStoreDraft({ ...storeDraft, address: v })} />
              <button type="button" className="primary" onClick={() => void (async () => {
                if (optionalPhone(storeDraft.phone)) {
                  setStorePhoneTouched(true);
                  requestAnimationFrame(() => document.querySelector<HTMLInputElement>('[data-field="storePhone"] input')?.focus());
                  return;
                }
                try {
                  setAuthStatus(await api.updateStoreProfile({
                    store_name: storeDraft.store_name.trim(),
                    owner_name: storeDraft.owner_name.trim(),
                    phone: storeDraft.phone.trim() || null,
                    address: storeDraft.address.trim() || null,
                  }));
                  setSettingsError("");
                  notify(t.saveStoreProfile);
                } catch (error) { setSettingsError(errorText(error, t)); }
              })()}>{t.saveStoreProfile}</button>
                </section>
              )}
              {settingsTab === "security" && isDesktop() && authStatus && (
                <section className="settings-panel" id="settings-panel-security" role="tabpanel" aria-labelledby="settings-tab-security">
              {!authStatus.has_credentials || credentialsJustCreated ? (
                <CreateCredentials
                  t={t}
                  onCreated={(status) => {
                    setAuthStatus(status);
                    setCredentialsJustCreated(true);
                    setLoginPromptDismissed(true);
                  }}
                  onDone={() => setCredentialsJustCreated(false)}
                />
              ) : (
                <>
              <SearchableSelect
                label={t.autoLock}
                value={String(authStatus.auto_lock_minutes)}
                searchable={false}
                options={[
                  { value: "0", label: t.autoLockOff },
                  { value: "5", label: `${formatCount(5)} ${t.autoLockMinutes}` },
                  { value: "15", label: `${formatCount(15)} ${t.autoLockMinutes}` },
                  { value: "30", label: `${formatCount(30)} ${t.autoLockMinutes}` },
                ]}
                onChange={(value) => void api.setAutoLockMinutes(Number(value)).then(setAuthStatus).catch((error) => setSettingsError(errorText(error, t)))}
              />
              <p className="hint">
                {authStatus.session_expires_at
                  ? `${t.sessionValidUntil}: ${formatDisplayDateTime(
                      new Date(authStatus.session_expires_at * 1000).toISOString(),
                      locale,
                      dateFormat,
                      timeFormat,
                    )}`
                  : t.sessionNotSaved}
              </p>
              <button type="button" className="ghost" onClick={() => void lockNow()}>
                {t.lockNow}
              </button>
                  <h3>{t.changePassword}</h3>
                  <button
                    type="button"
                    className="ghost password-visibility"
                    aria-pressed={showSettingsPassword}
                    onClick={() => setShowSettingsPassword(!showSettingsPassword)}
                  >
                    {showSettingsPassword ? t.hidePassword : t.showPassword}
                  </button>
              <TextField label={t.currentPassword} field="currentPassword" type={showSettingsPassword ? "text" : "password"} autoComplete="current-password" value={passwordDraft.current} onChange={(v) => setPasswordDraft({ ...passwordDraft, current: v })} />
              <TextField label={t.newPassword} field="newPassword" type={showSettingsPassword ? "text" : "password"} autoComplete="new-password" value={passwordDraft.next} error={passwordDraft.next && passwordDraft.next.length < 8 ? t.valPasswordShort : undefined} onChange={(v) => setPasswordDraft({ ...passwordDraft, next: v })} />
              <TextField label={t.confirmPassword} field="confirmPassword" type={showSettingsPassword ? "text" : "password"} autoComplete="new-password" value={passwordDraft.confirm} error={passwordDraft.confirm && passwordDraft.confirm !== passwordDraft.next ? t.valPasswordMatch : undefined} onChange={(v) => setPasswordDraft({ ...passwordDraft, confirm: v })} />
              <button type="button" className="primary" onClick={() => void (async () => {
                if (passwordDraft.next.length < 8) { setSettingsError(t.valPasswordShort); return; }
                if (passwordDraft.next !== passwordDraft.confirm) { setSettingsError(t.valPasswordMatch); return; }
                try {
                  await api.changePassword(passwordDraft.current, passwordDraft.next);
                  setPasswordDraft({ current: "", next: "", confirm: "" });
                  try { setAuthStatus(await api.authStatus()); } catch { /* keep last status */ }
                  setSettingsError("");
                  notify(t.changePassword);
                } catch (error) { setSettingsError(errorText(error, t)); }
              })()}>{t.changePassword}</button>
              {settingsError && <p className="notice error" role="alert">{settingsError}</p>}
                  <p className="hint">{t.recoveryNote}</p>
                </>
              )}
                </section>
              )}
              {settingsTab === "sync" && (
                <section className="settings-panel" id="settings-panel-sync" role="tabpanel" aria-labelledby="settings-tab-sync">
                  <SyncSettings t={t} notify={notify} onImported={() => { setSettingsOpen(false); void handleImported(); }} />
                </section>
              )}
              {settingsTab === "updates" && (
                <section className="settings-panel" id="settings-panel-updates" role="tabpanel" aria-labelledby="settings-tab-updates">
                  <UpdateSettings t={t} currentVersion={diagnostics?.app_version ?? "0.3.0"} visible={settingsOpen} onAvailableChange={setUpdateWaiting} />
                </section>
              )}
              {settingsTab === "shortcuts" && (
                <section className="settings-panel" id="settings-panel-shortcuts" role="tabpanel" aria-labelledby="settings-tab-shortcuts">
              <ul className="shortcut-list">
                <li><span>{t.shortcutDrawer}</span><kbd>Ctrl+B</kbd></li>
                <li><span>{t.shortcutPanels}</span><kbd>Esc</kbd></li>
                <li><span>{t.shortcutMove}</span><span><kbd>Tab</kbd> <kbd>Shift+Tab</kbd></span></li>
                <li><span>{t.shortcutChoose}</span><kbd>Enter</kbd></li>
                <li><span>{t.shortcutArrows}</span><span><kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd></span></li>
              </ul>
                </section>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
