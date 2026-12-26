import { useCallback, useEffect, useMemo, useState } from "react";
import {
  api,
  isDesktop,
  type Dashboard,
  type Diagnostics,
  type Item,
  type Party,
  type Payment,
  type PriceRule,
  type Sale,
  type Unit,
} from "../shared/api/client";
import { formatMoney, messages, todayIso, type Locale } from "../shared/i18n/messages";
import { applyTheme, storedTheme, type ThemePreference } from "../shared/theme/theme";
import { SaleEntry } from "../features/counter/SaleEntry";
import { LiveLedger } from "../features/ledger/LiveLedger";
import { MasterData } from "../features/master-data/MasterData";
import { Payments } from "../features/payments/Payments";
import { Reports } from "../features/reports/Reports";

type View = "counter" | "master" | "payments" | "reports";

export function App() {
  const [view, setView] = useState<View>("counter");
  const [locale, setLocale] = useState<Locale>(
    () => (localStorage.getItem("bazar-ledger-locale") === "bn" ? "bn" : "en"),
  );
  const [theme, setTheme] = useState<ThemePreference>(storedTheme);
  const [date, setDate] = useState(todayIso());
  const [farmers, setFarmers] = useState<Party[]>([]);
  const [wholesalers, setWholesalers] = useState<Party[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [priceRules, setPriceRules] = useState<PriceRule[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [diagnostics, setDiagnostics] = useState<Diagnostics | null>(null);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [editingSale, setEditingSale] = useState<Sale | null>(null);
  const t = useMemo(() => messages(locale), [locale]);

  const notify = useCallback((text: string, error = false) => {
    setNotice({ text, error });
  }, []);

  const refresh = useCallback(async () => {
    if (!isDesktop()) return;
    try {
      const [nextFarmers, nextWholesalers, nextItems, nextUnits, nextRules, nextSales, nextPayments, nextDashboard, nextDiagnostics] =
        await Promise.all([
          api.listParties("farmer", ""),
          api.listParties("wholesaler", ""),
          api.listItems(""),
          api.listUnits(),
          api.listPriceRules(),
          api.listSales(null, "", 100),
          api.listPayments(null, 100),
          api.dashboard(date),
          api.diagnostics(),
        ]);
      setFarmers(nextFarmers);
      setWholesalers(nextWholesalers);
      setItems(nextItems);
      setUnits(nextUnits);
      setPriceRules(nextRules);
      setSales(nextSales);
      setPayments(nextPayments);
      setDashboard(nextDashboard);
      setDiagnostics(nextDiagnostics);
    } catch (error) {
      notify(String(error), true);
    }
  }, [date, notify]);

  useEffect(() => {
    applyTheme(theme);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => {
      if (theme === "system") applyTheme("system");
    };
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("bazar-ledger-locale", locale);
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const nav: Array<[View, string]> = [
    ["counter", t.counter],
    ["master", t.masterData],
    ["payments", t.payments],
    ["reports", t.reports],
  ];

  return (
    <div className="shell">
      <header>
        <div>
          <h1>{t.appName}</h1>
          <small>
            {t.database}: {diagnostics ? (diagnostics.database_healthy ? t.healthy : t.unavailable) : t.unavailable}
            {" · "}{t.pendingSync}: {diagnostics?.pending_sync ?? "—"}
            {" · "}v{diagnostics?.app_version ?? "0.1.0"}
          </small>
        </div>
        <div className="header-controls">
          <label>
            {t.date}
            <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label>
            Language
            <select value={locale} onChange={(event) => setLocale(event.target.value as Locale)}>
              <option value="en">English</option>
              <option value="bn">বাংলা</option>
            </select>
          </label>
          <label>
            {t.theme}
            <select value={theme} onChange={(event) => setTheme(event.target.value as ThemePreference)}>
              <option value="system">{t.system}</option>
              <option value="light">{t.light}</option>
              <option value="dark">{t.dark}</option>
            </select>
          </label>
        </div>
      </header>

      <nav aria-label="Primary">
        {nav.map(([key, label]) => (
          <button key={key} className={view === key ? "nav active" : "nav"} onClick={() => setView(key)}>
            {label}
          </button>
        ))}
      </nav>

      {!isDesktop() && <div className="notice error" role="alert">{t.desktopRequired}</div>}
      {notice && (
        <div className={notice.error ? "notice error" : "notice"} role={notice.error ? "alert" : "status"}>
          {notice.text}
          <button className="ghost" aria-label="Dismiss" onClick={() => setNotice(null)}>×</button>
        </div>
      )}

      <main>
        {view === "counter" && (
          <div className="counter-layout">
            <SaleEntry
              t={t}
              date={date}
              farmers={farmers}
              wholesalers={wholesalers}
              items={items}
              units={units}
              onSaved={refresh}
              notify={notify}
              editing={editingSale}
              onCancelEdit={() => setEditingSale(null)}
            />
            <LiveLedger t={t} sales={sales} onChanged={refresh} notify={notify} onEdit={setEditingSale} />
          </div>
        )}
        {view === "master" && (
          <MasterData
            t={t}
            farmers={farmers}
            wholesalers={wholesalers}
            items={items}
            units={units}
            priceRules={priceRules}
            onChanged={refresh}
            notify={notify}
          />
        )}
        {view === "payments" && (
          <Payments
            t={t}
            date={date}
            farmers={farmers}
            wholesalers={wholesalers}
            payments={payments}
            onChanged={refresh}
            notify={notify}
          />
        )}
        {view === "reports" && (
          <Reports
            t={t}
            dashboard={dashboard}
            diagnostics={diagnostics}
            parties={[...farmers, ...wholesalers]}
            onChanged={refresh}
            notify={notify}
          />
        )}
      </main>

      <footer>
        <span>{t.turnover}: <strong>{formatMoney(dashboard?.turnover)}</strong></span>
        <span>{t.received}: <strong>{formatMoney(dashboard?.received)}</strong></span>
        <span>{t.paid}: <strong>{formatMoney(dashboard?.paid)}</strong></span>
        <span>{t.farmerPayable}: <strong>{formatMoney(dashboard?.farmer_payable)}</strong></span>
        <span>{t.wholesalerOutstanding}: <strong>{formatMoney(dashboard?.wholesaler_outstanding)}</strong></span>
        <span>{t.pendingSync}: <strong>{dashboard?.pending_sync ?? "—"}</strong></span>
      </footer>
    </div>
  );
}
