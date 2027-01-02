import { useEffect, useRef, useState } from "react";
import { api, isDesktop, type Party, type PartyKind, type Payment, type StoreProfile } from "../../shared/api/client";
import {
  errorText,
  formatMoney,
  methodLabel,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import {
  formatBusinessDateTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../../shared/date/dateFormat";
import { partyOption } from "../../shared/party/partyBalance";
import { Enrollment } from "../master-data/Enrollment";
import { ReceiptPhotoDialog } from "../../shared/party/ReceiptPhotoDialog";
import { ReasonDialog } from "../../shared/ui/ReasonDialog";
import { fill } from "../../shared/ui/ConfirmDialog";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { Tabs } from "../../shared/ui/Tabs";
import { SearchInput } from "../../shared/ui/SearchInput";
import { useBusy } from "../../shared/ui/useBusy";
import { useModalFocus } from "../../shared/ui/useModalFocus";
import { EmptyState } from "../../shared/ui/Section";
import { PartyAvatar, PartyIdentity } from "../../shared/party/PartyAvatar";
import { partyBalanceLabel } from "../../shared/party/partyBalance";
import { copyText, paymentReceiptText } from "../../shared/receipt/receiptText";
import { TextField } from "../../shared/validation/Field";
import { useValidation } from "../../shared/validation/useValidation";
import {
  maxLength,
  parseDecimalInputSafe,
  positiveDecimal,
  requiredSelect,
  type FieldErrors,
} from "../../shared/validation/validation";
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  BanIcon,
  BookIcon,
  CameraIcon,
  CopyIcon,
  LeafIcon,
  PencilIcon,
  StoreIcon,
  WalletIcon,
  XIcon,
} from "../../shared/ui/icons";
import { ActionButton } from "../../shared/ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  refreshKey: number;
  initialParty?: { id: string; kind: PartyKind; nonce: number } | null | undefined;
  store?: StoreProfile | null | undefined;
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
}

type Tab = "pay" | "receive" | "opening" | "history";
const METHODS = ["cash", "bank", "mobile_banking", "cheque"] as const;

/**
 * Payments, beginner first (owner feedback 2026-12-26: the stacked
 * forms were confusing). One job at a time: Pay farmer or Receive
 * from wholesaler, then 1 Who, 2 How much, 3 How. Opening balance
 * and History are quiet tabs, never competing forms on one screen.
 */
export function Payments({
  t,
  locale = "en",
  dateFormat,
  timeFormat,
  date,
  farmers,
  wholesalers,
  refreshKey,
  initialParty,
  store,
  onOpenProfile,
  onChanged,
  notify,
}: Props) {
  const [tab, setTab] = useState<Tab>("pay");
  const kind: PartyKind = tab === "receive" ? "wholesaler" : "farmer";
  const [partyId, setPartyId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState(
    () => localStorage.getItem("bazar-ledger-payment-method") ?? "cash",
  );
  const [reference, setReference] = useState("");
  const [openingPartyId, setOpeningPartyId] = useState("");
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingReference, setOpeningReference] = useState("");
  const [editing, setEditing] = useState<Payment | null>(null);
  const [voiding, setVoiding] = useState<Payment | null>(null);
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [total, setTotal] = useState(0);
  const seq = useRef(0);
  const { busy, run } = useBusy();
  const [enrollKind, setEnrollKind] = useState<PartyKind | null>(null);
  const [enrollTarget, setEnrollTarget] = useState<"payment" | "opening">("payment");
  const [enrollName, setEnrollName] = useState("");

  function focusField(field: string) {
    window.setTimeout(() => {
      document
        .querySelector<HTMLInputElement>(`[data-field="${field}"] input`)
        ?.focus();
    }, 0);
  }

  function openEnroll(target: "payment" | "opening", partyKind: PartyKind, name?: string) {
    setEnrollTarget(target);
    setEnrollName(name ?? "");
    setEnrollKind(partyKind);
  }

  function closeEnroll() {
    setEnrollKind(null);
    focusField("party");
  }
  const enrollPanelRef = useModalFocus<HTMLDivElement>(closeEnroll, enrollKind !== null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!initialParty) return;
    setTab(initialParty.kind === "farmer" ? "pay" : "receive");
    setPartyId(initialParty.id);
    setAmount("");
    setReference("");
  }, [initialParty]);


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
  const selected = parties.find((party) => party.id === partyId && party.kind === kind);
  const openingSelected = parties.find((party) => party.id === openingPartyId);

  const paymentValidation = useValidation(["party", "amount", "method", "reference"]);
  const paymentErrors: FieldErrors = {
    party: requiredSelect(selected ? partyId : "", "valSelectParty"),
    amount: positiveDecimal(amount, "valEnterAmount", "valAmountPositive"),
    method: requiredSelect(method, "valSelectMethod"),
    reference: maxLength(reference, 200, "valTextTooLong"),
  };
  const dueAmount = selected ? Number(selected.balance) : 0;
  const typedAmount = parseDecimalInputSafe(amount);
  const amountWarning =
    selected && typedAmount !== null && typedAmount > 0
      ? dueAmount > 0 && typedAmount > dueAmount
        ? t.valOverpayWarning
        : dueAmount <= 0
          ? t.valAdvanceWarning
          : undefined
      : undefined;
  const remaining =
    selected && typedAmount !== null && typedAmount > 0
      ? dueAmount - typedAmount
      : null;

  const openingValidation = useValidation(["party", "amount", "reference"]);
  const openingErrors: FieldErrors = {
    party: requiredSelect(openingPartyId, "valSelectParty"),
    amount: positiveDecimal(openingAmount, "valEnterAmount", "valAmountPositive"),
    reference: maxLength(openingReference, 200, "valTextTooLong"),
  };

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

  function pickTab(next: Tab) {
    setTab(next);
    if (next === "pay" || next === "receive") {
      setPartyId("");
      setAmount("");
      setReference("");
      paymentValidation.reset();
    }
  }

  const kindParties = (kind === "farmer" ? farmers : wholesalers).filter(
    (party) => party.active || party.id === partyId,
  );
  const openingOptions = parties
    .filter((party) => party.active)
    .map((party) => partyOption(t, party, true));

  const saveLabel = selected
    ? `${kind === "farmer" ? t.savePaymentTo : t.saveReceiptFrom} ${selected.name}`
    : kind === "farmer"
      ? t.payFarmer
      : t.receiveWholesaler;

  return (
    <div className="payments-simple">
      <Tabs
        className="payments-mode"
        tabClassName="payments-mode-btn"
        activeClassName="selected"
        ariaLabel={t.payments}
        active={tab === "pay" || tab === "receive" ? tab : null}
        onChange={pickTab}
        tabs={[
          { id: "pay" as const, label: <><ArrowUpRightIcon size={18} /> {t.payFarmer}</> },
          { id: "receive" as const, label: <><ArrowDownLeftIcon size={18} /> {t.receiveWholesaler}</> },
        ]}
      />
      <Tabs
        className="payments-quiet-tabs"
        tabClassName="ghost"
        activeClassName="selected"
        ariaLabel={t.openingBalance}
        active={tab === "opening" || tab === "history" ? tab : null}
        onChange={pickTab}
        tabs={[
          { id: "opening" as const, label: <><WalletIcon size={14} /> {t.openingBalance}</> },
          { id: "history" as const, label: <><BookIcon size={14} /> {t.history}</> },
        ]}
      />

      {(tab === "pay" || tab === "receive" || tab === "opening") && (
      <div className="payments-layout">
      {(tab === "pay" || tab === "receive") && (
        <section className="panel payments-card">
          <form
            noValidate
            ref={paymentValidation.formRef}
            onSubmit={(event) => {
              event.preventDefault();
              if (!paymentValidation.attempt(paymentErrors) || !selected) {
                notify(t.valCheckFields, true);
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
                notify(`${kind === "farmer" ? t.paymentSaved : t.receiptSaved}: ${selected.name} · ${formatMoney(payment.amount)}`);
                setAmount("");
                setReference("");
                paymentValidation.reset();
              });
            }}
          >
            <h3 className="payments-step">
              {kind === "farmer" ? <LeafIcon size={16} /> : <StoreIcon size={16} />}
              {t.stepWho}
            </h3>
            <SearchableSelect
              label={kind === "farmer" ? t.farmer : t.wholesaler}
              emptyText={kind === "farmer" ? t.noFarmersPicker : t.noWholesalersPicker}
              noMatchText={t.noMatch}
              value={selected ? partyId : ""}
              required
              placeholder={t.search}
              clearLabel={t.clear}
              optionsLabel={t.options}
              options={kindParties.map((party) => partyOption(t, party))}
              addLabel={kind === "farmer" ? t.enrollFarmer : t.enrollWholesaler}
              addText={t.add}
              onAdd={(name) => openEnroll("payment", kind, name)}
              onCreate={(name) => openEnroll("payment", kind, name)}
              field="party"
              error={paymentValidation.visible(paymentErrors, t, "party")}
              onBlur={() => paymentValidation.touch("party")}
              onChange={setPartyId}
            />

            <h3 className="payments-step">{t.stepHowMuch}</h3>
            <div className="payments-amount-row">
              <TextField
                label={t.amount}
                required
                inputMode="decimal" numeric="money"
                field="amount"
                error={paymentValidation.visible(paymentErrors, t, "amount")}
                warning={amountWarning}
                value={amount}
                onBlur={() => paymentValidation.touch("amount")}
                onChange={setAmount}
              />
              {selected && dueAmount > 0 && (
                <button
                  type="button"
                  className="ghost payments-full-due"
                  onClick={() => setAmount(selected.balance)}
                >
                  {kind === "farmer" ? t.payFullDue : t.receiveFullDue}:{" "}
                  {formatMoney(selected.balance)}
                </button>
              )}
            </div>
            {remaining !== null && (
              <p className="payments-remaining" role="status">
                {remaining > 0
                  ? `${t.dueLeftAfter}: ${formatMoney(remaining)}`
                  : remaining === 0
                    ? t.fullySettledAfter
                    : `${t.advanceAfter}: ${formatMoney(Math.abs(remaining))}`}
              </p>
            )}

            <h3 className="payments-step">{t.stepHow}</h3>
            <div className="payments-methods" role="group" aria-label={t.method}>
              {METHODS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={method === value}
                  className={method === value ? "ghost selected" : "ghost"}
                  onClick={() => {
                    setMethod(value);
                    localStorage.setItem("bazar-ledger-payment-method", value);
                  }}
                >
                  {methodLabel(t, value)}
                </button>
              ))}
            </div>
            <TextField
              label={t.reference}
              field="reference"
              error={paymentValidation.visible(paymentErrors, t, "reference")}
              value={reference}
              onBlur={() => paymentValidation.touch("reference")}
              onChange={setReference}
            />
            <ActionButton className="primary payments-save" type="submit" disabled={busy}>
              {saveLabel}
            </ActionButton>
          </form>
        </section>
      )}

      {tab === "opening" && (
        <section className="panel payments-card">
          <p className="hint">{t.openingOneLine}</p>
          <form
            noValidate
            ref={openingValidation.formRef}
            onSubmit={(event) => {
              event.preventDefault();
              if (!openingValidation.attempt(openingErrors) || !openingSelected) {
                notify(t.valCheckFields, true);
                return;
              }
              void execute(async () => {
                await api.openingBalance(
                  openingPartyId,
                  openingAmount,
                  date,
                  openingReference,
                );
                notify(t.openingSaved);
                setOpeningAmount("");
                setOpeningReference("");
                openingValidation.reset();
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
              options={openingOptions}
              addLabel={t.enrollFarmer}
              addText={t.add}
              onAdd={(name) => openEnroll("opening", "farmer", name)}
              onCreate={(name) => openEnroll("opening", "farmer", name)}
              field="party"
              error={openingValidation.visible(openingErrors, t, "party")}
              onBlur={() => openingValidation.touch("party")}
              onChange={setOpeningPartyId}
            />
            <TextField
              label={t.amount}
              required
              inputMode="decimal" numeric="money"
              field="amount"
              error={openingValidation.visible(openingErrors, t, "amount")}
              value={openingAmount}
              onBlur={() => openingValidation.touch("amount")}
              onChange={setOpeningAmount}
            />
            <TextField
              label={t.reference}
              field="reference"
              error={openingValidation.visible(openingErrors, t, "reference")}
              value={openingReference}
              onBlur={() => openingValidation.touch("reference")}
              onChange={setOpeningReference}
            />
            <ActionButton className="primary payments-save" type="submit" disabled={busy}>
              {t.saveOpeningBalance}
            </ActionButton>
          </form>
        </section>
      )}

        <aside className="payments-side">
          <section className="panel payments-summary">
            <h3>{t.dueSummary}</h3>
            {selected ? (
              <>
                <div className="payments-summary-party">
                  <PartyAvatar partyId={selected.id} name={selected.name} hasPhoto={selected.has_photo} size={40} />
                  <span>
                    <strong>{selected.name}</strong>
                    <small>{selected.code}</small>
                  </span>
                </div>
                <p className="payments-summary-due">{partyBalanceLabel(t, selected.kind, selected.balance)}</p>
                {remaining !== null && (
                  <p className="payments-remaining" role="status">
                    {remaining > 0
                      ? `${t.dueLeftAfter}: ${formatMoney(remaining)}`
                      : remaining === 0
                        ? t.fullySettledAfter
                        : `${t.advanceAfter}: ${formatMoney(Math.abs(remaining))}`}
                  </p>
                )}
              </>
            ) : (
              <p className="hint">{kind === "farmer" ? t.payFarmer : t.receiveWholesaler}</p>
            )}
          </section>
          <section className="panel payments-recent">
            <div className="panel-head compact-head">
              <h3>{t.recentPayments}</h3>
              <button type="button" className="ghost" onClick={() => pickTab("history")}>
                {t.viewAllHistory}
              </button>
            </div>
            <ul className="rows compact-rows">
              {payments
                .filter((payment) => payment.party_kind === kind)
                .slice(0, 6)
                .map((payment) => (
                  <li key={payment.id} className={payment.status === "voided" ? "voided" : ""}>
                    <span className="payments-recent-main">
                      <PartyIdentity
                        partyId={payment.party_id}
                        name={payment.party_name}
                        code={payment.party_code}
                        meta={`${formatBusinessDateTime(payment.business_date, payment.created_at, locale, dateFormat, timeFormat)} · ${methodLabel(t, payment.method)}`}
                        hasPhoto={payment.party_has_photo}
                        avatarSize={28}
                      />
                    </span>
                    <strong>{formatMoney(payment.amount)}</strong>
                  </li>
                ))}
            </ul>
            {payments.filter((payment) => payment.party_kind === kind).length === 0 && (
              <p className="hint">{t.noPaymentsYet}</p>
            )}
          </section>
        </aside>
      </div>
      )}

      {tab === "history" && (
        <section className="panel payments-history">
          <div className="panel-head compact-head">
            <h2>{t.history}</h2>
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
                <span className="payments-history-main">
                  <PartyIdentity
                    partyId={payment.party_id}
                    name={payment.party_name}
                    code={payment.party_code}
                    meta={`${formatBusinessDateTime(payment.business_date, payment.created_at, locale, dateFormat, timeFormat)} · ${payment.direction === "paid_to_farmer" ? t.paidToFarmer : t.receivedFromWholesaler} · ${methodLabel(t, payment.method)} · ${payment.status === "voided" ? t.voided : t.posted}${payment.reference ? ` · ${payment.reference}` : ""}`}
                    hasPhoto={payment.party_has_photo}
                    avatarSize={28}
                    title={t.viewProfile}
                    onClick={() => onOpenProfile(payment.party_id)}
                  />
                </span>
                <span className="row-end">
                  <strong>{formatMoney(payment.amount)}</strong>
                  <span className="row-actions">
                    <button
                      type="button"
                      className="ghost icon-only"
                      aria-label={t.copyReceipt}
                      title={t.copyReceipt}
                      disabled={busy}
                      onClick={() => {
                        void copyText(paymentReceiptText(payment, { t, locale, dateFormat, timeFormat, store })).then((ok) =>
                          notify(ok ? t.receiptCopied : t.copyFailed, !ok),
                        );
                      }}
                    >
                      <CopyIcon size={14} />
                    </button>
                    <button
                      type="button"
                      className="ghost icon-only"
                      aria-label={t.receiptPhoto}
                      title={t.receiptPhoto}
                      disabled={busy}
                      onClick={() => setReceiptFor(payment.id)}
                    >
                      <CameraIcon size={14} />
                    </button>
                  {payment.status === "posted" && (
                    <>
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
                    </>
                  )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {payments.length === 0 && (
            <EmptyState
              icon={<WalletIcon size={18} />}
              title={t.history}
              text={search ? t.noMatchingSales : t.noPaymentsYet}
              actionLabel={search ? t.clearSearch : t.payFarmer}
              onAction={
                search
                  ? () => {
                      setSearch("");
                      setPage(0);
                    }
                  : () => pickTab("pay")
              }
            />
          )}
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
      )}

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
              notify(t.changesSaved);
              setEditing(null);
            })
          }
        />
      )}
        {receiptFor && (
          <ReceiptPhotoDialog t={t} kind="receipt_payment" targetId={receiptFor} notify={notify} onClose={() => setReceiptFor(null)} />
        )}
      {voiding && (
        <ReasonDialog
          t={t}
          title={t.cancelPayment}
          body={fill(t.cancelPaymentBody, { name: voiding.party_name, amount: formatMoney(voiding.amount) })}
          confirmLabel={t.cancelPayment}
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
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={closeEnroll}
        >
          <div
            ref={enrollPanelRef}
            tabIndex={-1}
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label={enrollKind === "farmer" ? t.enrollFarmer : t.enrollWholesaler}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeEnroll();
            }}
          >
            <div className="panel-head">
              <h2>{enrollKind === "farmer" ? t.enrollFarmer : t.enrollWholesaler}</h2>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                onClick={closeEnroll}
              >
                <XIcon />
              </button>
            </div>
            <div className="action-row" role="group" aria-label={t.enrollFarmer}>
              <button
                type="button"
                className={enrollKind === "farmer" ? "ghost selected" : "ghost"}
                aria-pressed={enrollKind === "farmer"}
                onClick={() => setEnrollKind("farmer")}
              >
                {t.farmer}
              </button>
              <button
                type="button"
                className={enrollKind === "wholesaler" ? "ghost selected" : "ghost"}
                aria-pressed={enrollKind === "wholesaler"}
                onClick={() => setEnrollKind("wholesaler")}
              >
                {t.wholesaler}
              </button>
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
              initialName={enrollName}
              onEnrolled={async (party) => {
                if (enrollTarget === "payment") {
                  setTab(party.kind === "farmer" ? "pay" : "receive");
                  setPartyId(party.id);
                } else {
                  setOpeningPartyId(party.id);
                }
                setEnrollKind(null);
                await onChanged();
                focusField("amount");
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
