import { useEffect, useRef, useState } from "react";
import { api, isDesktop, type Party, type Payment } from "../../shared/api/client";
import {
  errorText,
  formatMoney,
  methodLabel,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { formatDisplayDate, type DateFormatPreference } from "../../shared/date/dateFormat";
import { partyOption } from "../../shared/party/partyBalance";
import { Enrollment } from "../master-data/Enrollment";
import type { PartyKind } from "../../shared/api/client";
import { ReasonDialog } from "../../shared/ui/ReasonDialog";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { SearchInput } from "../../shared/ui/SearchInput";
import { useBusy } from "../../shared/ui/useBusy";
import { EmptyState, SectionHeader } from "../../shared/ui/Section";
import { ArrowDownLeftIcon, ArrowUpRightIcon, BanIcon, PencilIcon, WalletIcon, XIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  refreshKey: number;
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

export function Payments({
  t,
  locale = "en",
  dateFormat,
  date,
  farmers,
  wholesalers,
  refreshKey,
  onOpenProfile,
  onChanged,
  notify,
}: Props) {
  const [partyId, setPartyId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState(() => localStorage.getItem("bazar-ledger-payment-method") ?? "cash");
  const [reference, setReference] = useState("");
  const [openingPartyId, setOpeningPartyId] = useState("");
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingReference, setOpeningReference] = useState("");
  const [editing, setEditing] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const seq = useRef(0);
  const { busy, run } = useBusy();

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isDesktop()) return;
    const current = ++seq.current;
    api
      .listPayments(null, debounced, pageSize, page * pageSize)
      .then((result) => {
        if (seq.current !== current) return;
        if (result.items.length === 0 && result.total > 0 && page > 0) {
          setPage(clampPage(page - 1, result.total, pageSize));
          return;
        }
        setPayments(result.items);
        setTotal(result.total);
      })
      .catch((error: unknown) => {
        if (seq.current === current) notify(errorText(error, t), true);
      });
  }, [debounced, page, pageSize, refreshKey, notify, t]);
  const parties = [...farmers, ...wholesalers];
  const selected = parties.find((party) => party.id === partyId);

  async function execute(action: () => Promise<void>) {
    await run(async () => {
      try {
        await action();
        await onChanged();
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  const partyOptions = parties
    .filter((party) => party.active)
    .map((party) => partyOption(t, party, true));
  const [enrollKind, setEnrollKind] = useState<PartyKind | null>(null);
  const [enrollTarget, setEnrollTarget] = useState<"payment" | "opening">("payment");

  return (
    <div className="grid two payments-layout">
      <section className="panel">
        <SectionHeader icon={<WalletIcon size={18} />} title={t.recordPayment} description={t.paymentDirectionHelp} />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!selected) {
              notify(t.select, true);
              return;
            }
            void execute(async () => {
              const payment = await api.recordPayment({
                party_kind: selected.kind,
                party_id: selected.id,
                direction:
                  selected.kind === "farmer"
                    ? "paid_to_farmer"
                    : "received_from_wholesaler",
                amount,
                method,
                reference: reference.trim() || null,
                business_date: date,
              });
              notify(`${selected.name}: ${formatMoney(payment.amount)}`);
              setAmount("");
              setReference("");
            });
          }}
        >
          <SearchableSelect
            label={`${t.farmer} / ${t.wholesaler}`}
            emptyText={t.noPeoplePicker}
            noMatchText={t.noMatch}
            value={partyId}
            required
            placeholder={t.search}
            clearLabel={t.clear}
            optionsLabel={t.options}
            options={partyOptions}
            addLabel={t.enrollFarmer}
            addText={t.add}
            onAdd={() => { setEnrollTarget("payment"); setEnrollKind("farmer"); }}
            onChange={setPartyId}
          />
          <label>
            {t.amount}
            <input
              required
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </label>
          <SearchableSelect
            label={t.method}
            value={method}
            searchable={false}
            clearLabel={t.clear}
            optionsLabel={t.options}
            options={[
              { value: "cash", label: t.cash },
              { value: "bank", label: t.bank },
              { value: "mobile_banking", label: t.mobileBanking },
              { value: "cheque", label: t.cheque },
            ]}
            onChange={(value) => { setMethod(value); localStorage.setItem("bazar-ledger-payment-method", value); }}
          />
          <label>
            {t.reference}
            <input
              value={reference}
              onChange={(event) => setReference(event.target.value)}
            />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {t.save}
          </button>
        </form>

        <SectionHeader icon={<WalletIcon size={18} />} title={t.openingBalance} description={t.openingBalanceSectionHelp} />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!openingPartyId) {
              notify(t.select, true);
              return;
            }
            void execute(async () => {
              await api.openingBalance(
                openingPartyId,
                openingAmount,
                date,
                openingReference,
              );
              notify(t.openingBalance);
              setOpeningAmount("");
              setOpeningReference("");
            });
          }}
        >
          <SearchableSelect
            label={`${t.farmer} / ${t.wholesaler}`}
            emptyText={t.noPeoplePicker}
            noMatchText={t.noMatch}
            value={openingPartyId}
            required
            placeholder={t.search}
            clearLabel={t.clear}
            optionsLabel={t.options}
            options={partyOptions}
            addLabel={t.enrollFarmer}
            addText={t.add}
            onAdd={() => { setEnrollTarget("opening"); setEnrollKind("farmer"); }}
            onChange={setOpeningPartyId}
          />
          <label>
            {t.amount}
            <input
              required
              inputMode="decimal"
              value={openingAmount}
              onChange={(event) => setOpeningAmount(event.target.value)}
            />
          </label>
          <label>
            {t.reference}
            <input
              value={openingReference}
              onChange={(event) => setOpeningReference(event.target.value)}
            />
          </label>
          <button className="primary" type="submit" disabled={busy}>
            {t.save}
          </button>
        </form>
      </section>

      <section className="panel">
        <div className="panel-head compact-head">
          <h2>{t.payments}</h2>
          <SearchInput
            label={t.search}
            placeholder={t.search}
            clearLabel={t.clear}
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(0);
            }}
          />
        </div>
        <ul className="rows compact-rows">
          {payments.map((payment) => (
            <li key={payment.id} className={payment.status === "voided" ? "voided" : ""}>
              <span>
                <button
                  type="button"
                  className="party-link"
                  title={t.viewProfile}
                  onClick={() => onOpenProfile(payment.party_id)}
                >
                  <span className="party-name">{payment.party_name}</span>
                  {payment.party_code && <small className="party-code">{payment.party_code}</small>}
                </button>{" "}
                <small>
                  {formatDisplayDate(payment.business_date, locale, dateFormat)} ·{" "}
                  <span className={payment.direction === "paid_to_farmer" ? "direction-label direction-out" : "direction-label direction-in"}>
                    {payment.direction === "paid_to_farmer" ? <ArrowUpRightIcon size={13} /> : <ArrowDownLeftIcon size={13} />}
                    {payment.direction === "paid_to_farmer" ? t.paidToFarmer : t.receivedFromWholesaler}
                  </span>{" "}
                  · {methodLabel(t, payment.method)} ·{" "}
                  {payment.status === "voided" ? t.voided : t.posted}
                  {payment.reference ? ` · ${payment.reference}` : ""}
                </small>
              </span>
              <span className="row-end">
                <strong>{formatMoney(payment.amount)}</strong>
                {payment.status === "posted" && (
                  <span className="row-actions">
                    <button
                      type="button"
                      className="ghost icon-only"
                      aria-label={t.edit}
                      title={t.edit}
                      disabled={busy}
                      onClick={() => setEditing(payment)}
                    >
                      <PencilIcon size={14} />
                    </button>
                    <button
                      type="button"
                      className="ghost danger icon-only"
                      aria-label={t.void}
                      title={t.void}
                      disabled={busy}
                      onClick={() => setVoiding(payment)}
                    >
                      <BanIcon size={14} />
                    </button>
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
        {payments.length === 0 && <EmptyState icon={<WalletIcon size={18} />} title={t.payments} text={search ? t.noMatchingSales : t.noPaymentsYet} actionLabel={search ? t.clearSearch : t.recordPayment} onAction={search ? () => { setSearch(""); setPage(0); } : () => document.querySelector<HTMLInputElement>(".payments-layout .picker-input")?.focus()} />}
        <Pagination
          t={t}
          total={total}
          page={page}
          pageSize={pageSize}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(0);
          }}
        />
      </section>
      {editing && (
        <ReasonDialog
          t={t}
          title={`${t.edit}: ${editing.party_name}`}
          reasonLabel={t.editReason}
          amountLabel={t.amount}
          initialAmount={editing.amount}
          referenceLabel={t.reference}
          initialReference={editing.reference ?? ""}
          busy={busy}
          onCancel={() => setEditing(null)}
          onConfirm={({ reason, amount: nextAmount, reference: nextReference }) =>
            void execute(async () => {
              await api.editPayment(
                editing.id,
                nextAmount,
                editing.method,
                nextReference.trim() || null,
                editing.business_date,
                reason,
              );
              notify(t.edit);
              setEditing(null);
            })
          }
        />
      )}
      {voiding && (
        <ReasonDialog
          t={t}
          title={`${t.void}: ${voiding.party_name}`}
          reasonLabel={t.voidReason}
          danger
          busy={busy}
          onCancel={() => setVoiding(null)}
          onConfirm={({ reason }) =>
            void execute(async () => {
              await api.voidPayment(voiding.id, reason);
              notify(t.voided);
              setVoiding(null);
            })
          }
        />
      )}
      {enrollKind && (
        <div className="modal-backdrop" role="presentation" onClick={() => setEnrollKind(null)}>
          <div className="modal-panel" role="dialog" aria-modal="true" aria-label={enrollKind === "farmer" ? t.enrollFarmer : t.enrollWholesaler} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === "Escape") setEnrollKind(null); }}>
            <div className="panel-head">
              <h2>{enrollKind === "farmer" ? t.enrollFarmer : t.enrollWholesaler}</h2>
              <button type="button" className="ghost icon-action" aria-label={t.cancel} onClick={() => setEnrollKind(null)}><XIcon /></button>
            </div>
            <div className="action-row" role="group" aria-label={t.enrollFarmer}>
              <button type="button" className={enrollKind === "farmer" ? "ghost selected" : "ghost"} aria-pressed={enrollKind === "farmer"} onClick={() => setEnrollKind("farmer")}>{t.farmer}</button>
              <button type="button" className={enrollKind === "wholesaler" ? "ghost selected" : "ghost"} aria-pressed={enrollKind === "wholesaler"} onClick={() => setEnrollKind("wholesaler")}>{t.wholesaler}</button>
            </div>
            <Enrollment
              key={enrollKind}
              t={t}
              locale={locale}
              dateFormat={dateFormat}
              kind={enrollKind}
              date={date}
              notify={notify}
              autoFocus
              onEnrolled={async (party) => {
                if (enrollTarget === "payment") setPartyId(party.id);
                else setOpeningPartyId(party.id);
                setEnrollKind(null);
                await onChanged();
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
