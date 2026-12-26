import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  isDesktop,
  type Party,
  type PartyProfile as Profile,
} from "../../shared/api/client";
import {
  errorText,
  formatMoney,
  methodLabel,
  movementLabel,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { useBusy } from "../../shared/ui/useBusy";
import { Checkbox } from "../../shared/ui/Checkbox";
import { DatePicker } from "../../shared/ui/DatePicker";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { SearchInput } from "../../shared/ui/SearchInput";
import { EmptyState, SectionHeader } from "../../shared/ui/Section";
import { BookIcon, BoxIcon, ChartIcon, ChevronLeftIcon, FileTextIcon, LeafIcon, StoreIcon, TagIcon, WalletIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  partyId: string;
  date: string;
  sameKindParties: Party[];
  onBack: () => void;
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}


export function PartyProfile({
  t,
  locale,
  partyId,
  date,
  sameKindParties,
  onBack,
  onOpenProfile,
  onChanged,
  notify,
}: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [allDates, setAllDates] = useState(true);
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [panel, setPanel] = useState<"none" | "edit" | "payment" | "opening" | "merge">("none");
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [mergeDuplicate, setMergeDuplicate] = useState("");
  const [mergeConfirmed, setMergeConfirmed] = useState(false);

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
  async function run(action: () => Promise<unknown>, message: string) {
    await runBusy(async () => {
      try {
        await action();
        notify(message);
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
  const totals = profile.totals;

  return (
    <div className="profile">
      <section className="panel profile-head">
        <div className="profile-title">
          <button type="button" className="ghost" onClick={onBack} autoFocus>
            <ChevronLeftIcon size={14} /> {t.back}
          </button>
          <span className="profile-kind" aria-hidden="true">
            {farmer ? <LeafIcon size={22} /> : <StoreIcon size={22} />}
          </span>
          <div>
            <h2>
              {party.name} <small>{party.code}</small>
            </h2>
            <small>
              {farmer ? t.farmerProfile : t.wholesalerProfile} ·{" "}
              {party.merged_into_id ? t.merged : party.active ? t.active : t.inactive} · {t.enrolledOn}:{" "}
              {profile.enrolled_at.slice(0, 10)}
              {party.phone ? ` · ${party.phone}` : ""}
              {party.address ? ` · ${party.address}` : ""}
            </small>
          </div>
          <div className="profile-balance">
            <small>{farmer ? t.currentPayable : t.outstandingBalance}</small>
            <strong>{formatMoney(totals.current_balance)}</strong>
          </div>
        </div>
        <div className="profile-actions">
          {!party.merged_into_id && (
            <>
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() => {
              setEditName(party.name);
              setEditPhone(party.phone ?? "");
              setEditAddress(party.address ?? "");
              setPanel(panel === "edit" ? "none" : "edit");
            }}
          >
            {t.editDetails}
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => setPanel(panel === "payment" ? "none" : "payment")}
          >
            {farmer ? t.recordPaymentFor : t.recordReceiptFor}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => setPanel(panel === "opening" ? "none" : "opening")}
          >
            {t.addOpeningBalance}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() => setPanel(panel === "merge" ? "none" : "merge")}
          >
            {t.merge}
          </button>
          <button
            type="button"
            className="ghost"
            onClick={() =>
              void run(
                () => api.updateParty(party, !party.active),
                party.active ? t.deactivate : t.activate,
              )
            }
          >
            {party.active ? t.deactivate : t.activate}
          </button>
            </>
          )}
          <button
            type="button"
            className="ghost"
            disabled={busy}
            onClick={() =>
              void (async () => {
                try {
                  const path = await api.exportPartyLedgerPdf(party.id);
                  if (path) notify(`${t.exportPdfLedger}: ${path}`);
                } catch (error) {
                  notify(errorText(error, t), true);
                }
              })()
            }
          >
            <FileTextIcon size={14} /> {t.exportPdfLedger}
          </button>
        </div>

        {panel === "edit" && (
          <form
            className="profile-form"
            onSubmit={(event) => {
              event.preventDefault();
              void run(
                () =>
                  api.updateParty(
                    { ...party, name: editName, phone: editPhone || null, address: editAddress || null },
                    party.active,
                  ),
                t.editDetails,
              );
            }}
          >
            <label>
              {t.name}
              <input required value={editName} onChange={(event) => setEditName(event.target.value)} />
            </label>
            <label>
              {t.phone}
              <input value={editPhone} onChange={(event) => setEditPhone(event.target.value)} />
            </label>
            <label>
              {t.villageAddress}
              <input value={editAddress} onChange={(event) => setEditAddress(event.target.value)} />
            </label>
            <button className="primary" type="submit">
              {t.save}
            </button>
          </form>
        )}

        {(panel === "payment" || panel === "opening") && (
          <form
            className="profile-form"
            onSubmit={(event) => {
              event.preventDefault();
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
            <label>
              {t.amount}
              <input
                required
                inputMode="decimal"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            {panel === "payment" && (
              <SearchableSelect
                label={t.method}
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
            <label>
              {t.reference}
              <input value={reference} onChange={(event) => setReference(event.target.value)} />
            </label>
            <button className="primary" type="submit">
              {t.save}
            </button>
          </form>
        )}

        {panel === "merge" && (
          <div className="profile-form">
            <SearchableSelect
              label={t.mergeDuplicateInto}
              emptyText={t.noPeoplePicker}
              noMatchText={t.noMatch}
              value={mergeDuplicate}
              clearable
              placeholder={t.search}
              options={sameKindParties
                .filter((candidate) => candidate.id !== party.id && !candidate.merged_into_id)
                .map((candidate) => ({
                  value: candidate.id,
                  label: `${candidate.code} ${candidate.name}`,
                  subtitle: formatMoney(candidate.balance),
                }))}
              onChange={setMergeDuplicate}
            />
            <Checkbox label={t.mergeConfirm} checked={mergeConfirmed} onChange={setMergeConfirmed} />
            <button
              type="button"
              className="primary"
              disabled={!mergeDuplicate || !mergeConfirmed}
              onClick={() =>
                void run(async () => {
                  await api.mergeParties(party.id, mergeDuplicate, "duplicate enrollment");
                  setMergeDuplicate("");
                  setMergeConfirmed(false);
                }, t.merge)
              }
            >
              {t.merge}
            </button>
          </div>
        )}

        <div className="profile-filters">
          <Checkbox label={t.allDates} checked={allDates} onChange={setAllDates} />
          {!allDates && (
            <>
              <DatePicker label={t.from} value={from} onChange={setFrom} locale={locale} todayLabel={t.today} max={to} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
              <DatePicker label={t.to} value={to} onChange={setTo} locale={locale} todayLabel={t.today} min={from} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
            </>
          )}
          <SearchInput label={t.search} placeholder={t.search} clearLabel={t.clear} value={search} onChange={setSearch} />
        </div>
      </section>

      <div className="grid two profile-grid">
        <section className="panel" aria-label={t.overview}>
          <SectionHeader icon={<ChartIcon size={18} />} title={t.overview} />
          <dl className="stats">
            <div>
              <dt>{farmer ? t.totalSold : t.totalBought}</dt>
              <dd>{formatMoney(totals.sales_total)}</dd>
            </div>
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
              <dd>{formatMoney(totals.current_balance)}</dd>
            </div>
            <div>
              <dt>{t.salesCount}</dt>
              <dd>{totals.sale_count}</dd>
            </div>
            <div>
              <dt>{farmer ? t.paymentsCount : t.receiptsCount}</dt>
              <dd>{totals.payment_count}</dd>
            </div>
            <div>
              <dt>{t.lastActivity}</dt>
              <dd>{totals.last_activity ?? "-"}</dd>
            </div>
          </dl>
          <h3>{t.details}</h3>
          <dl className="stats">
            <div>
              <dt>{t.name}</dt>
              <dd>{party.name}</dd>
            </div>
            <div>
              <dt>{t.phone}</dt>
              <dd>{party.phone ?? "-"}</dd>
            </div>
            <div>
              <dt>{t.villageAddress}</dt>
              <dd>{party.address ?? "-"}</dd>
            </div>
            <div>
              <dt>{t.enrolledOn}</dt>
              <dd>{profile.enrolled_at.slice(0, 10)}</dd>
            </div>
          </dl>
        </section>

        <section className="panel" aria-label={farmer ? t.sellingHistory : t.buyingHistory}>
          <SectionHeader icon={<BookIcon size={18} />} title={farmer ? t.sellingHistory : t.buyingHistory} />
          {profile.sales.length === 0 ? (
            <EmptyState compact icon={<BookIcon size={18} />} text={farmer ? t.noSellingYet : t.noBuyingYet} />
          ) : (
            <ul className="rows compact-rows">
              {profile.sales.map((sale) => (
                <li key={sale.id} className={sale.status === "voided" ? "voided" : ""}>
                  <span>
                    <button
                      type="button"
                      className="ghost compact-action"
                      onClick={() => onOpenProfile(farmer ? sale.wholesaler_id : sale.farmer_id)}
                    >
                      {farmer ? sale.wholesaler_name : sale.farmer_name}
                    </button>{" "}
                    <small>
                      {sale.business_date} ·{" "}
                      {sale.lines
                        .map((line) => `${line.item_name} ${line.quantity} ${line.unit_name}`)
                        .join(", ")}
                    </small>
                    {sale.note && <small> · {sale.note}</small>}{" "}
                    <small className={sale.status === "voided" ? "stamp voided" : "stamp"}>
                      {sale.status === "voided" ? t.voided : t.posted}
                    </small>
                  </span>
                  <strong>{formatMoney(sale.total)}</strong>
                </li>
              ))}
            </ul>
          )}
          <Pagination t={t} total={profile.total_sales} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(0); }} />
        </section>

        <section className="panel" aria-label={farmer ? t.paymentsToFarmer : t.receiptsFromWholesaler}>
          <SectionHeader icon={<WalletIcon size={18} />} title={farmer ? t.paymentsToFarmer : t.receiptsFromWholesaler} />
          {profile.payments.length === 0 ? (
            <EmptyState icon={<WalletIcon size={18} />} text={farmer ? t.noPaymentsYet : t.noReceiptsYet} actionLabel={farmer ? t.recordPaymentFor : t.recordReceiptFor} onAction={() => setPanel("payment")} />
          ) : (
            <ul className="rows compact-rows">
              {profile.payments.map((payment) => (
                <li key={payment.id} className={payment.status === "voided" ? "voided" : ""}>
                  <span>
                    {payment.business_date}{" "}
                    <small>
                      {methodLabel(t, payment.method)} · {payment.status === "voided" ? t.voided : t.posted}{payment.reference ? ` · ${payment.reference}` : ""}
                    </small>
                  </span>
                  <strong>{formatMoney(payment.amount)}</strong>
                </li>
              ))}
            </ul>
          )}
          <Pagination t={t} total={profile.total_payments} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(0); }} />
        </section>

        <section className="panel" aria-label={t.ledger}>
          <SectionHeader icon={<BookIcon size={18} />} title={t.ledger} />
          {profile.ledger.length === 0 ? (
            <EmptyState icon={<BookIcon size={18} />} text={t.noLedgerYet} actionLabel={t.addOpeningBalance} onAction={() => setPanel("opening")} />
          ) : (
            <ul className="rows compact-rows">
              {profile.ledger.map((entry) => (
                <li key={entry.id}>
                  <span>
                    {entry.business_date}{" "}
                    <small>
                      {movementLabel(t, entry.movement_type)}
                    </small>
                  </span>
                  <span className="row-end">
                    <strong>{formatMoney(entry.amount)}</strong>{" "}
                    <small>
                      {t.balance}: {formatMoney(entry.running_balance)}
                    </small>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <Pagination t={t} total={profile.total_ledger} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(0); }} />
        </section>

        <section className="panel" aria-label={farmer ? t.itemsSold : t.itemsBought}>
          <SectionHeader icon={<BoxIcon size={18} />} title={farmer ? t.itemsSold : t.itemsBought} />
          {profile.item_summary.length === 0 ? (
            <EmptyState compact icon={<BoxIcon size={18} />} text={t.noItemsYet} />
          ) : (
            <ul className="rows compact-rows">
              {profile.item_summary.map((row) => (
                <li key={`${row.item_name}-${row.unit_name}`}>
                  <span>
                    {row.item_name}{" "}
                    <small>
                      {row.quantity} {row.unit_name} · {row.sale_count}
                    </small>
                  </span>
                  <strong>{formatMoney(row.total)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!farmer && (
          <section className="panel" aria-label={t.priceRules}>
            <SectionHeader icon={<TagIcon size={18} />} title={t.priceRules} />
            {profile.price_rules.length === 0 ? (
              <EmptyState compact icon={<TagIcon size={18} />} text={t.noPriceRulesYet} />
            ) : (
              <ul className="rows compact-rows">
                {profile.price_rules.map((rule) => (
                  <li key={`${rule.item_name}-${rule.unit_name}-${rule.wholesaler_specific}`}>
                    <span>
                      {rule.item_name} / {rule.unit_name}{" "}
                      <small>{rule.wholesaler_specific ? t.forThisWholesaler : t.generalDefault}</small>
                    </span>
                    <strong>{formatMoney(rule.price)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
