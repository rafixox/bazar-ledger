import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  isDesktop,
  type ChargeBasis,
  type Party,
  type PartyProfile as Profile,
  type StoreProfile,
} from "../../shared/api/client";
import {
  errorText,
  formatMoney,
  formatQuantity,
  localizeDigits,
  methodLabel,
  movementLabel,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { useBusy } from "../../shared/ui/useBusy";
import { Checkbox } from "../../shared/ui/Checkbox";
import { DatePicker } from "../../shared/ui/DatePicker";
import {
  formatBusinessDateTime,
  formatDisplayDate,
  formatDisplayDateTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../../shared/date/dateFormat";
import { TextField } from "../../shared/validation/Field";
import { useValidation } from "../../shared/validation/useValidation";
import {
  dateRange,
  maxLength,
  optionalPhone,
  parseDecimalInputSafe,
  positiveDecimal,
  requiredSelect,
  requiredText,
  type FieldErrors,
} from "../../shared/validation/validation";
import { partyBalanceLabel, partyOption } from "../../shared/party/partyBalance";
import { PartyAvatar, PartyIdentity, clearPartyPhotoCache } from "../../shared/party/PartyAvatar";
import { WirelessPhotoDialog } from "../../shared/party/WirelessPhotoDialog";
import { PhotoField } from "../../shared/party/PhotoField";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { Tabs } from "../../shared/ui/Tabs";
import { ConfirmDialog, fill } from "../../shared/ui/ConfirmDialog";
import { InputDialog } from "../../shared/ui/InputDialog";
import { formatCount } from "../../shared/i18n/messages";
import { SearchInput } from "../../shared/ui/SearchInput";
import { EmptyState, SectionHeader } from "../../shared/ui/Section";
import { BookIcon, BoxIcon, ChartIcon, ChevronLeftIcon, CopyIcon, FileTextIcon, TagIcon, WalletIcon } from "../../shared/ui/icons";
import { balanceProofText, copyText } from "../../shared/receipt/receiptText";
import { useModalFocus } from "../../shared/ui/useModalFocus";
import {
  commissionDetailLabel,
  commissionModeLabel,
} from "../../shared/arot/commission";
import { ActionButton } from "../../shared/ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  partyId: string;
  date: string;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  sameKindParties: Party[];
  store?: StoreProfile | null | undefined;
  onBack: () => void;
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
}


export function PartyProfile({
  t,
  locale,
  partyId,
  date,
  dateFormat,
  timeFormat,
  sameKindParties,
  store,
  onBack,
  onOpenProfile,
  onChanged,
  notify,
}: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [preset, setPreset] = useState<"all" | "today" | "last7" | "month" | "custom">("all");
  const allDates = preset === "all";
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [kindFilter, setKindFilter] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [panel, setPanel] = useState<"none" | "payment" | "opening" | "merge">("none");
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDiscardEdit, setConfirmDiscardEdit] = useState(false);
  const [confirmStop, setConfirmStop] = useState(false);
  const [tab, setTab] = useState<"overview" | "recent" | "sales" | "payments" | "ledger" | "items" | "price" | "details">("overview");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editCommissionBasis, setEditCommissionBasis] = useState("");
  const [editCommissionRate, setEditCommissionRate] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [mergeDuplicate, setMergeDuplicate] = useState("");
  const [mergeConfirmed, setMergeConfirmed] = useState(false);
  const [photoError, setPhotoError] = useState<string | undefined>(undefined);
  const [wirelessOpen, setWirelessOpen] = useState(false);
  const editValidation = useValidation(["name", "phone", "address"]);
  const editErrors: FieldErrors = {
    name: requiredText(editName, "valEnterName"),
    phone: optionalPhone(editPhone),
    address: maxLength(editAddress, 200, "valTextTooLong"),
  };
  const moneyValidation = useValidation(["amount", "method", "reference"]);
  const moneyErrors: FieldErrors = {
    amount: positiveDecimal(amount, "valEnterAmount", "valAmountPositive"),
    method: panel === "payment" ? requiredSelect(method, "valSelectMethod") : undefined,
    reference: maxLength(reference, 200, "valTextTooLong"),
  };
  const mergeValidation = useValidation(["duplicate", "confirm"]);
  const mergeErrors: FieldErrors = {
    duplicate: requiredSelect(mergeDuplicate, "valSelectDuplicate"),
    confirm: mergeConfirmed ? undefined : "valConfirmMerge",
  };
  const applyPreset = (next: typeof preset) => {
    setPreset(next);
    setPage(0);
    const today = todayIso();
    if (next === "today") { setFrom(today); setTo(today); }
    if (next === "last7") {
      const start = new Date(`${today}T00:00:00`);
      start.setDate(start.getDate() - 6);
      setFrom(start.toISOString().slice(0, 10)); setTo(today);
    }
    if (next === "month") { setFrom(`${today.slice(0, 8)}01`); setTo(today); }
  };
  const rangeError = !allDates && dateRange(from, to) ? t.valDateRange : undefined;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    if (!isDesktop()) return;
    const seq = ++loadSeq.current;
    try {
      const next = await api.partyProfile(
        partyId,
        allDates ? null : from,
        allDates ? null : to,
        debouncedSearch,
        pageSize,
        page * pageSize,
      );
      if (loadSeq.current !== seq) return;
      const maxTotal = Math.max(next.total_sales, next.total_payments, next.total_ledger);
      if (
        maxTotal > 0 &&
        page > 0 &&
        next.sales.length === 0 &&
        next.payments.length === 0 &&
        next.ledger.length === 0
      ) {
        setPage(clampPage(page - 1, maxTotal, pageSize));
        return;
      }
      setProfile(next);
    } catch (error) {
      if (loadSeq.current === seq) notify(errorText(error, t), true);
    }
  }, [partyId, allDates, from, to, debouncedSearch, page, pageSize, notify, t]);

  useEffect(() => {
    setPage(0);
  }, [partyId, allDates, from, to, debouncedSearch]);

  useEffect(() => {
    void load();
  }, [load]);

  const { busy, run: runBusy } = useBusy();
  async function run(action: () => Promise<unknown>, message: string | null) {
    await runBusy(async () => {
      try {
        await action();
        if (message) notify(message);
        setPanel("none");
        setAmount("");
        setReference("");
        await onChanged();
        await load();
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  const editDirty =
    editOpen &&
    profile !== null &&
    (editName !== profile.party.name ||
      editPhone !== (profile.party.phone ?? "") ||
      editAddress !== (profile.party.address ?? "") ||
      editCommissionBasis !== (profile.party.commission_basis ?? "") ||
      editCommissionRate !== (profile.party.commission_rate ?? ""));
  const requestCloseEdit = () => {
    if (busy) return;
    if (editDirty) {
      setConfirmDiscardEdit(true);
      return;
    }
    setConfirmDiscardEdit(false);
    setEditOpen(false);
  };
  const editPanelRef = useModalFocus<HTMLFormElement>(
    requestCloseEdit,
    editOpen && !wirelessOpen,
  );

  if (!profile) {
    return (
      <section className="panel">
        <button type="button" className="ghost" onClick={onBack}>
          <ChevronLeftIcon size={14} /> {t.back}
        </button>
        <p className="empty">{t.unavailable}</p>
      </section>
    );
  }

  const party = profile.party;
  const farmer = party.kind === "farmer";
  const dueAmount = Number(party.balance);
  const typedAmount = parseDecimalInputSafe(amount);
  const amountWarning =
    panel === "payment" && typedAmount !== null && typedAmount > 0
      ? dueAmount > 0 && typedAmount > dueAmount
        ? t.valOverpayWarning
        : dueAmount <= 0
          ? t.valAdvanceWarning
          : undefined
      : undefined;
  const filterOptions = (() => {
    const opt = (value: string, label: string) => ({ value, label });
    if (tab === "sales") return [opt("posted", t.posted), opt("voided", t.voided), opt("edited", t.edited)];
    if (tab === "payments") return ["cash", "bank", "mobile_banking", "cheque"].map((m) => opt(m, methodLabel(t, m))).concat([opt("voided", t.voided)]);
    if (tab === "ledger") return [opt("sale", t.sales), opt("payment", t.paymentsTab), opt("opening_balance", t.openingBalance)];
    if (tab === "items") return [...new Set(profile.item_summary.map((row) => row.unit_name))].map((unit) => opt(unit, unit));
    if (tab === "price") return [...new Set(profile.price_rules.map((row) => row.unit_name))].map((unit) => opt(unit, unit));
    return [];
  })();
  const needle = search.trim().toLowerCase();
  const filteredSales = profile.sales.filter((sale) =>
    !kindFilter || (kindFilter === "edited" ? sale.revision > 1 : sale.status === kindFilter));
  const filteredPayments = profile.payments.filter((payment) =>
    !kindFilter || payment.method === kindFilter || payment.status === kindFilter);
  const filteredLedger = profile.ledger.filter((entry) =>
    !kindFilter || entry.source_type === kindFilter);
  const filteredItems = profile.item_summary.filter((row) =>
    (!kindFilter || row.unit_name === kindFilter) &&
    (!needle || row.item_name.toLowerCase().includes(needle) || row.unit_name.toLowerCase().includes(needle)));
  const filteredRules = profile.price_rules.filter((row) =>
    (!kindFilter || row.unit_name === kindFilter) &&
    (!needle || row.item_name.toLowerCase().includes(needle)));
  const totals = profile.totals;

  return (
    <div className="profile">
      <section className="panel profile-head">
        <div className="profile-title">
          <button type="button" className="ghost" onClick={onBack} autoFocus>
            <ChevronLeftIcon size={14} /> {t.back}
          </button>
          <PartyAvatar partyId={party.id} name={party.name} hasPhoto={party.has_photo} size={52} />
          <div className="profile-identity">
            <h2>
              {party.name} <small>{party.code}</small>
            </h2>
            <small>
              {farmer ? t.farmerProfile : t.wholesalerProfile} ·{" "}
              {party.merged_into_id ? t.merged : party.active ? t.active : t.inactive} · {t.enrolledOn}:{" "}
              {formatDisplayDateTime(profile.enrolled_at, locale, dateFormat, timeFormat)}
              {party.phone ? ` · ${localizeDigits(party.phone)}` : ""}
              {party.address ? ` · ${party.address}` : ""}
            </small>
          </div>
          <div className="profile-balance">
            <small>{farmer ? t.currentPayable : t.outstandingBalance}</small>
            <strong>{partyBalanceLabel(t, party.kind, totals.current_balance)}</strong>
          </div>
        </div>
        <div className="profile-actions">
          {!party.merged_into_id && (
            <>
          <button
            type="button"
            className={editOpen ? "ghost selected" : "ghost"}
            aria-haspopup="dialog"
            aria-pressed={editOpen}
            disabled={busy}
            onClick={() => {
              setEditName(party.name);
              setEditPhone(party.phone ?? "");
              setEditAddress(party.address ?? "");
              setEditCommissionBasis(party.commission_basis ?? "");
              setEditCommissionRate(party.commission_rate ?? "");
              setPhotoError(undefined);
              setConfirmDiscardEdit(false);
              editValidation.reset();
              setPanel("none");
              setEditOpen(true);
            }}
          >
            {t.editDetails}
          </button>
          <ActionButton feedback={false}
            type="button"
            className="primary"
            aria-haspopup="dialog"
            onClick={() => { moneyValidation.reset(); setPanel("payment"); }}
          >
            {farmer ? t.recordPaymentFor : t.recordReceiptFor}
          </ActionButton>
          <button
            type="button"
            className="ghost"
            aria-haspopup="dialog"
            onClick={() => { moneyValidation.reset(); setPanel("opening"); }}
          >
            {t.addOpeningBalance}
          </button>
          <span className="danger-zone">
          <button
            type="button"
            className="ghost"
            aria-haspopup="dialog"
            onClick={() => { mergeValidation.reset(); setPanel("merge"); }}
          >
            {t.merge}
          </button>
          <button
            type="button"
            className={party.active ? "ghost danger" : "ghost"}
            onClick={() => {
              if (party.active) setConfirmStop(true);
              else void run(() => api.updateParty(party, true), t.activate);
            }}
          >
            {party.active ? t.deactivate : t.activate}
          </button>
          </span>
            </>
          )}
          <button
            type="button"
            className="ghost utility"
            disabled={busy}
            onClick={() => {
              void copyText(balanceProofText({ ...party, balance: totals.current_balance }, date, { t, locale, dateFormat, timeFormat, store })).then((ok) =>
                notify(ok ? t.balanceCopied : t.copyFailed, !ok),
              );
            }}
          >
            <CopyIcon size={14} /> {t.copyBalance}
          </button>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() =>
              void (async () => {
                try {
                  const path = await api.exportPartyLedgerPdf(party.id);
                  if (path) notify(t.pdfSaved, false, { label: t.openFile, run: () => void api.openFile(path) });
                } catch (error) {
                  notify(errorText(error, t), true);
                }
              })()
            }
          >
            <FileTextIcon size={14} /> {t.exportPdfLedger}
          </button>
        </div>

        {(panel === "payment" || panel === "opening") && (
          <InputDialog
            t={t}
            title={panel === "payment" ? (farmer ? t.recordPaymentFor : t.recordReceiptFor) : t.addOpeningBalance}
            subtitle={`${party.name} · ${party.code}`}
            primaryLabel={
              panel === "payment"
                ? `${farmer ? t.savePaymentTo : t.saveReceiptFrom} ${party.name}`
                : `${t.saveOldDueFor} ${party.name}`
            }
            busy={busy}
            formRef={moneyValidation.formRef}
            onCancel={() => setPanel("none")}
            onSubmit={(event) => {
              event.preventDefault();
              if (!moneyValidation.attempt(moneyErrors)) return;
              if (panel === "payment") {
                void run(
                  () =>
                    api.recordPayment({
                      party_kind: party.kind,
                      party_id: party.id,
                      direction: farmer ? "paid_to_farmer" : "received_from_wholesaler",
                      amount,
                      method,
                      reference: reference || null,
                      business_date: date,
                    }),
                  farmer ? t.recordPaymentFor : t.recordReceiptFor,
                );
              } else {
                void run(
                  () => api.openingBalance(party.id, amount, date, reference),
                  t.addOpeningBalance,
                );
              }
            }}
          >
            <TextField label={t.amount} required inputMode="decimal" numeric="money" field="amount" error={moneyValidation.visible(moneyErrors, t, "amount")} warning={amountWarning} value={amount} onBlur={() => moneyValidation.touch("amount")} onChange={setAmount} />
            {panel === "payment" && (
              <SearchableSelect
                label={t.method}
                required
                field="method"
                error={moneyValidation.visible(moneyErrors, t, "method")}
                onBlur={() => moneyValidation.touch("method")}
                value={method}
                searchable={false}
                options={[
                  { value: "cash", label: t.cash },
                  { value: "bank", label: t.bank },
                  { value: "mobile_banking", label: t.mobileBanking },
                  { value: "cheque", label: t.cheque },
                ]}
                onChange={setMethod}
              />
            )}
            <TextField label={t.reference} field="reference" error={moneyValidation.visible(moneyErrors, t, "reference")} value={reference} onBlur={() => moneyValidation.touch("reference")} onChange={setReference} />
          </InputDialog>
        )}

        {panel === "merge" && (
          <InputDialog
            t={t}
            title={t.merge}
            subtitle={`${party.name} · ${party.code}`}
            primaryLabel={t.merge}
            busy={busy}
            formRef={mergeValidation.formRef}
            onCancel={() => setPanel("none")}
            onSubmit={(event) => {
              event.preventDefault();
              if (!mergeValidation.attempt(mergeErrors)) return;
              void run(async () => {
                await api.mergeParties(party.id, mergeDuplicate, "duplicate enrollment");
                setMergeDuplicate("");
                setMergeConfirmed(false);
              }, t.merge);
            }}
          >
            <SearchableSelect
              label={t.mergeDuplicateInto}
              emptyText={t.noPeoplePicker}
              noMatchText={t.noMatch}
              value={mergeDuplicate}
              clearable
              placeholder={t.search}
              options={sameKindParties
                .filter((candidate) => candidate.id !== party.id && !candidate.merged_into_id)
                .map((candidate) => partyOption(t, candidate))}
              required
              field="duplicate"
              error={mergeValidation.visible(mergeErrors, t, "duplicate")}
              onBlur={() => mergeValidation.touch("duplicate")}
              onChange={setMergeDuplicate}
            />
            <Checkbox label={t.mergeConfirm} checked={mergeConfirmed} field="confirm" error={mergeValidation.visible(mergeErrors, t, "confirm")} onChange={setMergeConfirmed} />
          </InputDialog>
        )}

        <div className="profile-filters" role="group" aria-label={t.search}>
          <div className="segmented" role="group" aria-label={t.allDates}>
            {([
              ["all", t.allDates], ["today", t.today], ["last7", t.last7Days],
              ["month", t.thisMonth], ["custom", t.customDates],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" className={preset === id ? "segmented-active" : ""}
                aria-pressed={preset === id} onClick={() => applyPreset(id)}>{label}</button>
            ))}
          </div>
          {preset === "custom" && (
            <>
              <DatePicker label={t.from} value={from} onChange={(value) => { setFrom(value); setPage(0); }} locale={locale} dateFormat={dateFormat} todayLabel={t.today} max={to} field="from" error={rangeError} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
              <DatePicker label={t.to} value={to} onChange={(value) => { setTo(value); setPage(0); }} locale={locale} dateFormat={dateFormat} todayLabel={t.today} min={from} field="to" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
            </>
          )}
          <SearchInput label={t.searchItemName} placeholder={t.searchItemName} clearLabel={t.clear} value={search} onChange={(value) => { setSearch(value); setPage(0); }} />
          {tab !== "overview" && tab !== "recent" && tab !== "details" && (
            <SearchableSelect
              label={t.filterAll}
              hideLabel
              emptyText={t.noMatch}
              noMatchText={t.noMatch}
              value={kindFilter}
              clearable
              placeholder={t.filterAll}
              options={filterOptions}
              onChange={(value) => { setKindFilter(value); setPage(0); }}
            />
          )}
          {(preset !== "all" || search || kindFilter) && (
            <button type="button" className="ghost" onClick={() => { applyPreset("all"); setSearch(""); setKindFilter(""); }}>
              {t.clearFilters}
            </button>
          )}
        </div>
      </section>

      <Tabs
        className="master-tabs profile-tabs"
        ariaLabel={t.overview}
        active={tab}
        onChange={(id) => { setTab(id); setPage(0); }}
        tabs={[
          { id: "overview" as const, label: t.overview },
          { id: "recent" as const, label: t.recentActivity },
          { id: "sales" as const, label: <>{farmer ? t.selling : t.buying} <span className="tab-count">{formatCount(profile.total_sales)}</span></> },
          { id: "payments" as const, label: <>{farmer ? t.paymentsTab : t.receiptsTab} <span className="tab-count">{formatCount(profile.total_payments)}</span></> },
          { id: "ledger" as const, label: <>{t.ledger} <span className="tab-count">{formatCount(profile.total_ledger)}</span></> },
          { id: "items" as const, label: <>{t.itemsTab} <span className="tab-count">{formatCount(profile.item_summary.length)}</span></> },
          ...(!farmer ? [{ id: "price" as const, label: <>{t.priceRules} <span className="tab-count">{formatCount(profile.price_rules.length)}</span></> }] : []),
          { id: "details" as const, label: t.details },
        ]}
      />

      {tab === "overview" && (
        <section className="panel" aria-label={t.overview}>
          <SectionHeader icon={<ChartIcon size={18} />} title={t.overview} />
          <dl className="stats">
            <div>
              <dt>{farmer ? t.totalSold : t.totalBought}</dt>
              <dd>{formatMoney(totals.sales_total)}</dd>
            </div>
            <div>
              <dt>{t.totalKg}</dt>
              <dd>{formatQuantity(totals.total_kg ?? "0")} {t.kg}</dd>
            </div>
            {farmer ? (
              <>
                <div><dt>{t.commission}</dt><dd>{formatMoney(totals.commission_total ?? "0")}</dd></div>
                <div><dt>{t.farmerNet}</dt><dd>{formatMoney(totals.farmer_net_total ?? totals.sales_total)}</dd></div>
              </>
            ) : (
              <>
                <div><dt>{t.khajna}</dt><dd>{formatMoney(totals.khajna_total ?? "0")}</dd></div>
                <div><dt>{t.wholesalerTotal}</dt><dd>{formatMoney(totals.wholesaler_total ?? totals.sales_total)}</dd></div>
              </>
            )}
            <div>
              <dt>{farmer ? t.totalPaid : t.totalReceived}</dt>
              <dd>{formatMoney(totals.payments_total)}</dd>
            </div>
            <div>
              <dt>{t.openingBalance}</dt>
              <dd>{formatMoney(totals.opening_total)}</dd>
            </div>
            <div>
              <dt>{farmer ? t.currentPayable : t.outstandingBalance}</dt>
              <dd>{partyBalanceLabel(t, party.kind, totals.current_balance)}</dd>
            </div>
            <div>
              <dt>{t.salesCount}</dt>
              <dd>{formatCount(totals.sale_count)}</dd>
            </div>
            <div>
              <dt>{farmer ? t.paymentsCount : t.receiptsCount}</dt>
              <dd>{formatCount(totals.payment_count)}</dd>
            </div>
            <div>
              <dt>{t.lastActivity}</dt>
              <dd>{totals.last_activity ? formatDisplayDate(totals.last_activity, locale, dateFormat) : "-"}</dd>
            </div>
          </dl>
        </section>
      )}

      {tab === "recent" && (
        <section className="panel" aria-label={t.recentActivity}>
          <SectionHeader icon={<BookIcon size={18} />} title={t.recentActivity} />
          {profile.sales.length === 0 && profile.payments.length === 0 ? (
            <EmptyState compact icon={<BookIcon size={18} />} text={t.noLedgerYet} />
          ) : (
            <ul className="rows compact-rows">
              {profile.sales.slice(0, 5).map((sale) => (
                <li key={sale.id}>
                  <span className="profile-recent-main">
                    <PartyIdentity
                      partyId={farmer ? sale.wholesaler_id : sale.farmer_id}
                      name={farmer ? sale.wholesaler_name : sale.farmer_name}
                      code={farmer ? sale.wholesaler_code : sale.farmer_code}
                      meta={formatBusinessDateTime(sale.business_date, sale.created_at, locale, dateFormat, timeFormat)}
                      hasPhoto={farmer ? sale.wholesaler_has_photo : sale.farmer_has_photo}
                      avatarSize={28}
                      title={t.viewProfile}
                      onClick={() => onOpenProfile(farmer ? sale.wholesaler_id : sale.farmer_id)}
                    />
                  </span>
                  <strong>{formatMoney(sale.total)}</strong>
                </li>
              ))}
              {profile.payments.slice(0, 5).map((payment) => (
                <li key={payment.id}>
                  <span>{formatBusinessDateTime(payment.business_date, payment.created_at, locale, dateFormat, timeFormat)} <small>{methodLabel(t, payment.method)}</small></span>
                  <strong>{formatMoney(payment.amount)}</strong>
                </li>
              ))}
            </ul>
          )}
          <div className="action-row">
            <button type="button" className="ghost" onClick={() => setTab("sales")}>{t.viewAll}: {farmer ? t.selling : t.buying}</button>
            <button type="button" className="ghost" onClick={() => setTab("payments")}>{t.viewAll}: {farmer ? t.paymentsTab : t.receiptsTab}</button>
          </div>
        </section>
      )}

      {tab === "sales" && (
        <section className="panel" aria-label={farmer ? t.sellingHistory : t.buyingHistory}>
          <SectionHeader icon={<BookIcon size={18} />} title={farmer ? t.sellingHistory : t.buyingHistory} />
          {filteredSales.length === 0 ? (
            <EmptyState compact icon={<BookIcon size={18} />} text={farmer ? t.noSellingYet : t.noBuyingYet} />
          ) : (
            <div className="table-wrap"><table className="profile-table profile-sales-table">
              <thead><tr><th>{t.dateTime}</th><th>{farmer ? t.wholesaler : t.farmer}</th><th>{t.item}</th><th>{t.status}</th><th className="num">{t.total}</th></tr></thead>
              <tbody>
              {filteredSales.map((sale) => (
                <tr key={sale.id} className={sale.status === "voided" ? "voided" : ""}>
                  <td className="cell-date">{formatBusinessDateTime(sale.business_date, sale.created_at, locale, dateFormat, timeFormat)}</td>
                  <td><PartyIdentity partyId={farmer ? sale.wholesaler_id : sale.farmer_id} name={farmer ? sale.wholesaler_name : sale.farmer_name} code={farmer ? sale.wholesaler_code : sale.farmer_code} hasPhoto={farmer ? sale.wholesaler_has_photo : sale.farmer_has_photo} avatarSize={28} title={t.viewProfile} onClick={() => onOpenProfile(farmer ? sale.wholesaler_id : sale.farmer_id)} /></td>
                  <td>{sale.lines.map((line) => `${line.item_name} ${formatQuantity(line.quantity)} ${line.unit_name}`).join(", ")}{sale.note ? ` · ${sale.note}` : ""}</td>
                  <td><small className={sale.status === "voided" ? "stamp voided" : "stamp"}>{sale.status === "voided" ? t.voided : t.posted}</small></td>
                  <td className="num"><strong>{formatMoney(sale.total)}</strong></td>
                </tr>
              ))}
              </tbody></table></div>
          )}
          <Pagination t={t} total={profile.total_sales} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(0); }} />
        </section>
      )}

      {tab === "payments" && (
        <section className="panel" aria-label={farmer ? t.paymentsToFarmer : t.receiptsFromWholesaler}>
          <SectionHeader icon={<WalletIcon size={18} />} title={farmer ? t.paymentsToFarmer : t.receiptsFromWholesaler} />
          {filteredPayments.length === 0 ? (
            <EmptyState icon={<WalletIcon size={18} />} text={farmer ? t.noPaymentsYet : t.noReceiptsYet} actionLabel={farmer ? t.recordPaymentFor : t.recordReceiptFor} onAction={() => setPanel("payment")} />
          ) : (
            <div className="table-wrap"><table className="profile-table">
              <thead><tr><th>{t.dateTime}</th><th>{t.method}</th><th>{t.reference}</th><th>{t.status}</th><th className="num">{t.amount}</th></tr></thead>
              <tbody>
              {filteredPayments.map((payment) => (
                <tr key={payment.id} className={payment.status === "voided" ? "voided" : ""}>
                  <td className="cell-date">{formatBusinessDateTime(payment.business_date, payment.created_at, locale, dateFormat, timeFormat)}</td>
                  <td>{methodLabel(t, payment.method)}</td>
                  <td>{payment.reference ?? "-"}</td>
                  <td>{payment.status === "voided" ? t.voided : t.posted}</td>
                  <td className="num"><strong>{formatMoney(payment.amount)}</strong></td>
                </tr>
              ))}
              </tbody></table></div>
          )}
          <Pagination t={t} total={profile.total_payments} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(0); }} />
        </section>
      )}

      {tab === "ledger" && (
        <section className="panel" aria-label={t.ledger}>
          <SectionHeader icon={<BookIcon size={18} />} title={t.ledger} />
          {filteredLedger.length === 0 ? (
            <EmptyState icon={<BookIcon size={18} />} text={t.noLedgerYet} actionLabel={t.addOpeningBalance} onAction={() => setPanel("opening")} />
          ) : (
            <div className="table-wrap"><table className="profile-table">
              <thead><tr><th>{t.dateTime}</th><th>{t.movement}</th><th className="num">{t.amount}</th><th className="num">{t.runningBalance}</th></tr></thead>
              <tbody>
              {filteredLedger.map((entry) => (
                <tr key={entry.id}>
                  <td className="cell-date">{formatBusinessDateTime(entry.business_date, entry.created_at, locale, dateFormat, timeFormat)}</td>
                  <td>{movementLabel(t, entry.movement_type)}
                    {entry.detail?.counterparty ? <small className="party-meta"> · {entry.detail.counterparty}</small> : null}
                    {entry.detail?.lines.map((line) => (
                      <small key={`${line.item_name}-${line.unit_name}`} className="party-meta">
                        {line.item_name} {formatQuantity(line.quantity)} {line.unit_name} × {formatMoney(line.unit_price)}
                        {entry.detail?.commission_mode !== "full_sale" &&
                        Number(line.commission_amount ?? 0) > 0
                          ? ` · ${t.commission} ${formatMoney(line.commission_amount ?? "0")}${commissionDetailLabel(t, line.commission_basis, line.commission_rate, line.commission_source)}`
                          : ""}
                      </small>
                    ))}
                    {Number(entry.detail?.commission_total ?? 0) > 0 && (
                      <small className="party-meta">
                        {t.commission} ({commissionModeLabel(t, entry.detail?.commission_mode)})
                        {entry.detail?.commission_mode === "full_sale"
                          ? commissionDetailLabel(t, entry.detail?.commission_basis, entry.detail?.commission_rate, entry.detail?.commission_source)
                          : ""}: {formatMoney(entry.detail?.commission_total ?? "0")}
                        {entry.detail?.commission_mode === "full_sale"
                          ? ` · ${t.commissionItemRatesIgnored}`
                          : ""}
                      </small>
                    )}
                    {entry.detail?.method ? <small className="party-meta"> · {methodLabel(t, entry.detail.method)}{entry.detail.reference ? ` · ${entry.detail.reference}` : ""}</small> : null}
                  </td>
                  <td className="num"><strong>{formatMoney(entry.amount)}</strong></td>
                  <td className="num">{formatMoney(entry.running_balance)}</td>
                </tr>
              ))}
              </tbody></table></div>
          )}
          <Pagination t={t} total={profile.total_ledger} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(0); }} />
        </section>
      )}

      {tab === "items" && (
        <section className="panel" aria-label={farmer ? t.itemsSold : t.itemsBought}>
          <SectionHeader icon={<BoxIcon size={18} />} title={farmer ? t.itemsSold : t.itemsBought} />
          {filteredItems.length === 0 ? (
            <EmptyState compact icon={<BoxIcon size={18} />} text={t.noItemsYet} />
          ) : (
            <div className="table-wrap"><table className="profile-table">
              <thead><tr><th>{t.item}</th><th>{t.unit}</th><th className="num">{t.quantity}</th><th className="num">{t.salesCount}</th><th className="num">{t.total}</th></tr></thead>
              <tbody>
              {filteredItems.map((row) => (
                <tr key={`${row.item_name}-${row.unit_name}`}>
                  <td>{row.item_name}</td><td>{row.unit_name}</td>
                  <td className="num">{formatQuantity(row.quantity)}</td><td className="num">{formatCount(row.sale_count)}</td>
                  <td className="num"><strong>{formatMoney(row.total)}</strong></td>
                </tr>
              ))}
              </tbody></table></div>
          )}
        </section>
      )}

      {tab === "price" && !farmer && (
          <section className="panel" aria-label={t.priceRules}>
            <SectionHeader icon={<TagIcon size={18} />} title={t.priceRules} />
            {filteredRules.length === 0 ? (
              <EmptyState compact icon={<TagIcon size={18} />} text={t.noPriceRulesYet} />
            ) : (
              <div className="table-wrap"><table className="profile-table">
                <thead><tr><th>{t.item}</th><th>{t.unit}</th><th>{t.status}</th><th className="num">{t.unitPrice}</th></tr></thead>
                <tbody>
                {filteredRules.map((rule) => (
                  <tr key={`${rule.item_name}-${rule.unit_name}-${rule.wholesaler_specific}`}>
                    <td>{rule.item_name}</td><td>{rule.unit_name}</td>
                    <td>{rule.wholesaler_specific ? t.forThisWholesaler : t.generalDefault}</td>
                    <td className="num"><strong>{formatMoney(rule.price)}</strong></td>
                  </tr>
                ))}
                </tbody></table></div>
            )}
          </section>
      )}
      {tab === "details" && (
        <section className="panel" aria-label={t.details}>
          <SectionHeader icon={<BookIcon size={18} />} title={t.details} />
          <dl className="stats">
            <div><dt>{t.name}</dt><dd>{party.name} {party.code}</dd></div>
            <div><dt>{t.phone}</dt><dd>{party.phone ? localizeDigits(party.phone) : "-"}</dd></div>
            <div><dt>{t.villageAddress}</dt><dd>{party.address ?? "-"}</dd></div>
            <div><dt>{t.enrolledOn}</dt><dd>{formatDisplayDateTime(profile.enrolled_at, locale, dateFormat, timeFormat)}</dd></div>
            <div><dt>{t.status}</dt><dd>{party.merged_into_id ? t.merged : party.active ? t.active : t.inactive}</dd></div>
          </dl>
        </section>
      )}
      {editOpen && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => event.target === event.currentTarget && requestCloseEdit()}
        >
          <form
            ref={(node) => { editPanelRef.current = node; editValidation.formRef.current = node; }}
            className="modal-panel profile-edit-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t.editDetails}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (!editValidation.attempt(editErrors)) return;
              void runBusy(async () => {
                try {
                  await api.updateParty(
                    { ...party, name: editName.trim(), phone: editPhone.trim() || null, address: editAddress.trim() || null },
                    party.active,
                  );
                  if (party.kind === "farmer") {
                    await api.setPartyCommission(
                      party.id,
                      editCommissionBasis ? (editCommissionBasis as ChargeBasis) : null,
                      editCommissionBasis ? editCommissionRate.trim() || "0" : null,
                    );
                  }
                  notify(t.changesSaved);
                  setConfirmDiscardEdit(false);
                  setEditOpen(false);
                  await onChanged();
                  await load();
                } catch (error) {
                  notify(errorText(error, t), true);
                }
              });
            }}
          >
            <div className="profile-edit-head">
              <h3>{t.editDetails}</h3>
              <small>{party.name} · {party.code}</small>
            </div>
            <div className="profile-edit-body">
            <PhotoField
              t={t}
              partyId={party.id}
              name={editName || party.name}
              hasPhoto={party.has_photo}
              pending={false}
              error={photoError}
              busy={busy}
              onPick={() => {
                void (async () => {
                  try {
                    const path = await api.pickPartyPhotoFile();
                    if (!path) return;
                    await api.setPartyPhoto(party.id, path);
                    clearPartyPhotoCache(party.id);
                    setPhotoError(undefined);
                    await onChanged();
                    await load();
                  } catch (error) {
                    setPhotoError(errorText(error, t));
                  }
                })();
              }}
              onWireless={() => setWirelessOpen(true)}
              onRemove={() => {
                void (async () => {
                  try {
                    await api.removePartyPhoto(party.id);
                    clearPartyPhotoCache(party.id);
                    setPhotoError(undefined);
                    await onChanged();
                    await load();
                  } catch (error) {
                    setPhotoError(errorText(error, t));
                  }
                })();
              }}
            />
            <TextField label={t.name} required field="name" error={editValidation.visible(editErrors, t, "name")} value={editName} onBlur={() => editValidation.touch("name")} onChange={(value) => { setEditName(value); setConfirmDiscardEdit(false); }} />
            <TextField label={t.phone} inputMode="tel" numeric="phone" field="phone" error={editValidation.visible(editErrors, t, "phone")} value={editPhone} onBlur={() => editValidation.touch("phone")} onChange={(value) => { setEditPhone(value); setConfirmDiscardEdit(false); }} />
            <TextField label={t.villageAddress} field="address" error={editValidation.visible(editErrors, t, "address")} value={editAddress} onBlur={() => editValidation.touch("address")} onChange={(value) => { setEditAddress(value); setConfirmDiscardEdit(false); }} />
            {party.kind === "farmer" && (
              <>
                <SearchableSelect
                  label={t.commissionOverride}
                  value={editCommissionBasis}
                  searchable={false}
                  clearable
                  placeholder={t.noOverride}
                  clearLabel={t.clear}
                  options={[
                    { value: "percent", label: t.basisPercent },
                    { value: "per_kg", label: t.basisPerKg },
                  ]}
                  onChange={(value) => { setEditCommissionBasis(value); setConfirmDiscardEdit(false); }}
                />
                {editCommissionBasis && (
                  <TextField label={t.overrideRate} field="commissionRate" numeric="quantity" value={editCommissionRate} onChange={(value) => { setEditCommissionRate(value); setConfirmDiscardEdit(false); }} />
                )}
              </>
            )}
            </div>
            <div className="dialog-actions profile-edit-actions">
              {confirmDiscardEdit ? (
                <>
                  <span role="alert">{t.discardChanges}</span>
                  <button type="button" className="ghost" disabled={busy} onClick={() => setConfirmDiscardEdit(false)}>
                    {t.keepEditing}
                  </button>
                  <button
                    type="button"
                    className="ghost danger"
                    disabled={busy}
                    onClick={() => {
                      setConfirmDiscardEdit(false);
                      setEditOpen(false);
                    }}
                  >
                    {t.discard}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="ghost" disabled={busy} onClick={requestCloseEdit}>
                    {t.cancel}
                  </button>
                  <ActionButton className="primary" type="submit" disabled={busy}>
                    {t.saveChanges}
                  </ActionButton>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    {confirmStop && (
        <ConfirmDialog
          t={t}
          title={t.deactivate}
          body={fill(t.stopUsingBody, { name: party.name, code: party.code })}
          confirmLabel={t.deactivate}
          busy={busy}
          onCancel={() => setConfirmStop(false)}
          onConfirm={() => {
            setConfirmStop(false);
            void run(async () => {
              await api.updateParty(party, false);
              notify(fill(t.partyStopped, { name: party.name }), false, {
                label: t.undo,
                run: () => void run(() => api.updateParty(party, true), t.activate),
              });
            }, null);
          }}
        />
      )}
    {wirelessOpen && (
        <WirelessPhotoDialog
          t={t}
          kind="party"
          targetId={party.id}
          notify={notify}
          onClose={() => setWirelessOpen(false)}
          onAccepted={() => {
            clearPartyPhotoCache(party.id);
            void onChanged();
            void load();
          }}
        />
      )}
    </div>
  );
}