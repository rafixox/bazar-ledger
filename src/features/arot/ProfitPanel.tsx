import { useCallback, useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type KhajnaPayout,
  type OperatorEntry,
  type ProfitReport,
} from "../../shared/api/client";
import {
  errorText,
  formatCount,
  formatMoney,
  formatQuantity,
  methodLabel,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { formatDisplayDate, type DateFormatPreference } from "../../shared/date/dateFormat";
import { ConfirmDialog } from "../../shared/ui/ConfirmDialog";
import { InputDialog } from "../../shared/ui/InputDialog";
import { DatePicker } from "../../shared/ui/DatePicker";
import { EmptyState } from "../../shared/ui/Section";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { ChartIcon } from "../../shared/ui/icons";
import { TextField } from "../../shared/validation/Field";
import { ReceiptPhotoDialog } from "../../shared/party/ReceiptPhotoDialog";
import { ActionButton, reportActionResult } from "../../shared/ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  refreshKey: number;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

type EntryDraft = {
  id: string | null;
  kind: string;
  category: string;
  amount: string;
  business_date: string;
  method: string;
  reference: string;
  note: string;
};

type PayoutDraft = {
  id: string | null;
  recipient_name: string;
  recipient_kind: string;
  amount: string;
  business_date: string;
  method: string;
  reference: string;
  note: string;
};

const emptyEntry = (kind: string): EntryDraft => ({
  id: null,
  kind,
  category: "",
  amount: "",
  business_date: todayIso(),
  method: "cash",
  reference: "",
  note: "",
});

const emptyPayout = (): PayoutDraft => ({
  id: null,
  recipient_name: "",
  recipient_kind: "samity",
  amount: "",
  business_date: todayIso(),
  method: "cash",
  reference: "",
  note: "",
});

export function ProfitPanel({ t, locale, dateFormat, refreshKey, onChanged, notify }: Props) {
  const [from, setFrom] = useState(todayIso());
  const [to, setTo] = useState(todayIso());
  const [report, setReport] = useState<ProfitReport | null>(null);
  const [entryDraft, setEntryDraft] = useState<EntryDraft | null>(null);
  const [payoutDraft, setPayoutDraft] = useState<PayoutDraft | null>(null);
  const [cancelEntry, setCancelEntry] = useState<OperatorEntry | null>(null);
  const [cancelPayout, setCancelPayout] = useState<KhajnaPayout | null>(null);
  const [photo, setPhoto] = useState<{ kind: "operator_entry" | "khajna_payout"; id: string } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!isDesktop()) return;
    try {
      setReport(await api.profitReport(from, to));
      setError("");
    } catch (err) {
      setError(errorText(err, t));
    }
  }, [from, to, t]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const methodOptions = [
    { value: "cash", label: t.cash },
    { value: "bank", label: t.bank },
    { value: "mobile_banking", label: t.mobileBanking },
    { value: "cheque", label: t.cheque },
  ];

  async function saveEntry() {
    if (!entryDraft) return;
    const input = {
      kind: entryDraft.kind,
      category: entryDraft.category.trim(),
      amount: entryDraft.amount.trim(),
      business_date: entryDraft.business_date,
      method: entryDraft.method,
      reference: entryDraft.reference.trim() || null,
      note: entryDraft.note.trim() || null,
    };
    try {
      if (entryDraft.id) {
        await api.updateOperatorEntry(entryDraft.id, input, t.editExpense);
      } else {
        await api.createOperatorEntry(input);
      }
      setEntryDraft(null);
      notify(entryDraft.kind === "expense" ? t.expenseSaved : t.otherIncomeSaved);
      await load();
      await onChanged();
    } catch (err) {
      reportActionResult("failure");
      setError(errorText(err, t));
    }
  }

  async function savePayout() {
    if (!payoutDraft) return;
    const input = {
      recipient_name: payoutDraft.recipient_name.trim(),
      recipient_kind: payoutDraft.recipient_kind,
      amount: payoutDraft.amount.trim(),
      business_date: payoutDraft.business_date,
      method: payoutDraft.method,
      reference: payoutDraft.reference.trim() || null,
      note: payoutDraft.note.trim() || null,
    };
    try {
      if (payoutDraft.id) {
        await api.updateKhajnaPayout(payoutDraft.id, input, t.editKhajnaPayout);
      } else {
        await api.createKhajnaPayout(input);
      }
      setPayoutDraft(null);
      notify(t.khajnaPayoutSaved);
      await load();
      await onChanged();
    } catch (err) {
      reportActionResult("failure");
      setError(errorText(err, t));
    }
  }

  return (
    <div className="profit-panel">
      <p className="hint">{t.recordedMoneyNote} {t.khajnaNotProfit}</p>
      <div className="date-range">
        <DatePicker label={t.from} value={from} onChange={setFrom} locale={locale} dateFormat={dateFormat} todayLabel={t.today} max={to} field="profitFrom" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
        <DatePicker label={t.to} value={to} onChange={setTo} locale={locale} dateFormat={dateFormat} todayLabel={t.today} min={from} field="profitTo" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {report && (
        <>
          <dl className="stats profit-stats">
            <div><dt>{t.commissionIncome}</dt><dd>{formatMoney(report.commission_income)}</dd></div>
            <div><dt>{t.otherIncome}</dt><dd>{formatMoney(report.other_income)}</dd></div>
            <div><dt>{t.expenses}</dt><dd>{formatMoney(report.expenses_total)}</dd></div>
            <div><dt>{t.netProfit}</dt><dd>{formatMoney(report.net_profit)}</dd></div>
            <div><dt>{t.totalKg}</dt><dd>{formatQuantity(report.total_kg)} {t.kg}</dd></div>
            <div><dt>{t.averagePerKg}</dt><dd>{report.average_profit_per_kg ? formatMoney(report.average_profit_per_kg) : "-"}</dd></div>
          </dl>
          {report.missing_kg_sale_count > 0 && (
            <p className="hint">{t.missingKgWarning} ({formatCount(report.missing_kg_sale_count)} {t.sales})</p>
          )}
          <section aria-label={t.khajna}>
            <h3>{t.khajna}</h3>
            <dl className="stats">
              <div><dt>{t.khajnaCharged}</dt><dd>{formatMoney(report.khajna_charged)}</dd></div>
              <div><dt>{t.khajnaCollected}</dt><dd>{formatMoney(report.khajna_collected)}</dd></div>
              <div><dt>{t.khajnaPaidOut}</dt><dd>{formatMoney(report.khajna_paid_out)}</dd></div>
              <div><dt>{t.khajnaOwed}</dt><dd>{formatMoney(report.khajna_owed)}</dd></div>
              <div><dt>{t.khajnaCollectedNotPaid}</dt><dd>{formatMoney(report.khajna_collected_not_paid)}</dd></div>
            </dl>
          </section>
          <div className="profit-columns">
            <section aria-label={t.topItems}>
              <h3>{t.topItems}</h3>
              {report.top_items.length === 0 ? (
                <EmptyState compact icon={<ChartIcon size={18} />} text={t.noItemActivity} />
              ) : (
                <ul className="rows compact-rows">
                  {report.top_items.map((row) => (
                    <li key={`${row.item_name}-${row.unit_name}`}>
                      <span>{row.item_name} <small>{formatQuantity(row.total_kg ?? "0")} {t.kg} · {t.commission} {formatMoney(row.commission_total ?? "0")}</small></span>
                      <strong>{formatMoney(row.total)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-label={t.topFarmers}>
              <h3>{t.topFarmers}</h3>
              <ul className="rows compact-rows">
                {report.top_farmers.map((row) => (
                  <li key={row.party_id}>
                    <span>{row.party_name} <small>{row.party_code ?? ""} · {formatQuantity(row.total_kg)} {t.kg}</small></span>
                    <strong>{formatMoney(row.commission_total)}</strong>
                  </li>
                ))}
              </ul>
            </section>
            <section aria-label={t.topWholesalers}>
              <h3>{t.topWholesalers}</h3>
              <ul className="rows compact-rows">
                {report.top_wholesalers.map((row) => (
                  <li key={row.party_id}>
                    <span>{row.party_name} <small>{row.party_code ?? ""} · {t.khajna} {formatMoney(row.khajna_total)}</small></span>
                    <strong>{formatMoney(row.gross_total)}</strong>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </>
      )}

      <div className="action-row">
        <ActionButton feedback={false} type="button" className="primary" onClick={() => setEntryDraft(emptyEntry("expense"))}>{t.addExpense}</ActionButton>
        <button type="button" className="ghost" onClick={() => setEntryDraft(emptyEntry("other_income"))}>{t.addOtherIncome}</button>
        <button type="button" className="ghost" onClick={() => setPayoutDraft(emptyPayout())}>{t.recordKhajnaPayout}</button>
      </div>

      {entryDraft && (
        <InputDialog
          t={t}
          title={entryDraft.id ? (entryDraft.kind === "expense" ? t.editExpense : t.addOtherIncome) : entryDraft.kind === "expense" ? t.addExpense : t.addOtherIncome}
          primaryLabel={entryDraft.kind === "expense" ? t.saveExpense : t.saveOtherIncome}
          onCancel={() => setEntryDraft(null)}
          onSubmit={(event) => { event.preventDefault(); void saveEntry(); }}
        >
          <TextField label={t.expenseCategory} field="entryCategory" required value={entryDraft.category} onChange={(v) => setEntryDraft({ ...entryDraft, category: v })} />
            <TextField label={t.amount} field="entryAmount" numeric="money" required value={entryDraft.amount} onChange={(v) => setEntryDraft({ ...entryDraft, amount: v })} />
            <DatePicker label={t.date} value={entryDraft.business_date} onChange={(v) => setEntryDraft({ ...entryDraft, business_date: v })} locale={locale} dateFormat={dateFormat} todayLabel={t.today} field="entryDate" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
            <SearchableSelect label={t.method} value={entryDraft.method} searchable={false} options={methodOptions} onChange={(v) => setEntryDraft({ ...entryDraft, method: v })} />
            <TextField label={t.reference} field="entryReference" value={entryDraft.reference} onChange={(v) => setEntryDraft({ ...entryDraft, reference: v })} />
            <TextField label={t.note} field="entryNote" value={entryDraft.note} onChange={(v) => setEntryDraft({ ...entryDraft, note: v })} />
        </InputDialog>
      )}

      {payoutDraft && (
        <InputDialog
          t={t}
          title={payoutDraft.id ? t.editKhajnaPayout : t.recordKhajnaPayout}
          subtitle={payoutDraft.recipient_name || undefined}
          primaryLabel={t.saveKhajnaPayout}
          onCancel={() => setPayoutDraft(null)}
          onSubmit={(event) => { event.preventDefault(); void savePayout(); }}
        >
          <TextField label={t.khajnaRecipient} field="payoutRecipient" required value={payoutDraft.recipient_name} onChange={(v) => setPayoutDraft({ ...payoutDraft, recipient_name: v })} />
            <SearchableSelect
              label={t.khajnaRecipientKind}
              value={payoutDraft.recipient_kind}
              searchable={false}
              options={[
                { value: "samity", label: t.recipientSamity },
                { value: "market_committee", label: t.recipientMarketCommittee },
                { value: "ijaradar", label: t.recipientIjaradar },
                { value: "local_authority", label: t.recipientLocalAuthority },
                { value: "other", label: t.recipientOther },
              ]}
              onChange={(v) => setPayoutDraft({ ...payoutDraft, recipient_kind: v })}
            />
            <TextField label={t.amount} field="payoutAmount" numeric="money" required value={payoutDraft.amount} onChange={(v) => setPayoutDraft({ ...payoutDraft, amount: v })} />
            <DatePicker label={t.date} value={payoutDraft.business_date} onChange={(v) => setPayoutDraft({ ...payoutDraft, business_date: v })} locale={locale} dateFormat={dateFormat} todayLabel={t.today} field="payoutDate" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
            <SearchableSelect label={t.method} value={payoutDraft.method} searchable={false} options={methodOptions} onChange={(v) => setPayoutDraft({ ...payoutDraft, method: v })} />
            <TextField label={t.reference} field="payoutReference" value={payoutDraft.reference} onChange={(v) => setPayoutDraft({ ...payoutDraft, reference: v })} />
            <TextField label={t.note} field="payoutNote" value={payoutDraft.note} onChange={(v) => setPayoutDraft({ ...payoutDraft, note: v })} />
        </InputDialog>
      )}

      <section aria-label={t.expenses}>
        <h3>{t.expenses} / {t.otherIncome}</h3>
        {!report || report.operator_entries.length === 0 ? (
          <EmptyState compact icon={<ChartIcon size={18} />} text={t.noExpenses} />
        ) : (
          <ul className="rows compact-rows">
            {report.operator_entries.map((entry) => (
              <li key={entry.id}>
                <span>
                  {entry.category}{" "}
                  <small>
                    {entry.kind === "expense" ? t.expenses : t.otherIncome} · {formatDisplayDate(entry.business_date, locale, dateFormat)} · {methodLabel(t, entry.method)}
                    {entry.reference ? ` · ${entry.reference}` : ""}
                    {entry.status === "voided" ? ` · ${t.voided}` : ""}
                  </small>
                </span>
                <span className="row-end">
                  <strong>{formatMoney(entry.amount)}</strong>
                  {entry.status === "posted" && (
                    <>
                      <button type="button" className="ghost" onClick={() => setPhoto({ kind: "operator_entry", id: entry.id })}>{t.receiptPhoto}</button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() =>
                          setEntryDraft({
                            id: entry.id,
                            kind: entry.kind,
                            category: entry.category,
                            amount: entry.amount,
                            business_date: entry.business_date,
                            method: entry.method,
                            reference: entry.reference ?? "",
                            note: entry.note ?? "",
                          })
                        }
                      >
                        {t.edit}
                      </button>
                      <button type="button" className="ghost danger" onClick={() => setCancelEntry(entry)}>{t.cancelExpense}</button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label={t.khajnaPaidOut}>
        <h3>{t.khajnaPaidOut}</h3>
        {!report || report.khajna_payouts.length === 0 ? (
          <EmptyState compact icon={<ChartIcon size={18} />} text={t.noKhajnaPayouts} />
        ) : (
          <ul className="rows compact-rows">
            {report.khajna_payouts.map((payout) => (
              <li key={payout.id}>
                <span>
                  {payout.recipient_name}{" "}
                  <small>
                    {formatDisplayDate(payout.business_date, locale, dateFormat)} · {methodLabel(t, payout.method)}
                    {payout.reference ? ` · ${payout.reference}` : ""}
                    {payout.status === "voided" ? ` · ${t.voided}` : ""}
                  </small>
                </span>
                <span className="row-end">
                  <strong>{formatMoney(payout.amount)}</strong>
                  {payout.status === "posted" && (
                    <>
                      <button type="button" className="ghost" onClick={() => setPhoto({ kind: "khajna_payout", id: payout.id })}>{t.receiptPhoto}</button>
                      <button
                        type="button"
                        className="ghost"
                        onClick={() =>
                          setPayoutDraft({
                            id: payout.id,
                            recipient_name: payout.recipient_name,
                            recipient_kind: payout.recipient_kind,
                            amount: payout.amount,
                            business_date: payout.business_date,
                            method: payout.method,
                            reference: payout.reference ?? "",
                            note: payout.note ?? "",
                          })
                        }
                      >
                        {t.edit}
                      </button>
                      <button type="button" className="ghost danger" onClick={() => setCancelPayout(payout)}>{t.cancelKhajnaPayout}</button>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {cancelEntry && (
        <ConfirmDialog
          t={t}
          title={t.cancelExpense}
          body={`${cancelEntry.category} · ${formatMoney(cancelEntry.amount)}`}
          confirmLabel={t.cancelExpense}
          onCancel={() => setCancelEntry(null)}
          onConfirm={() => {
            void (async () => {
              try {
                await api.voidOperatorEntry(cancelEntry.id, t.cancelExpense);
                setCancelEntry(null);
                await load();
                await onChanged();
              } catch (err) {
                setError(errorText(err, t));
                setCancelEntry(null);
              }
            })();
          }}
        />
      )}
      {cancelPayout && (
        <ConfirmDialog
          t={t}
          title={t.cancelKhajnaPayout}
          body={`${cancelPayout.recipient_name} · ${formatMoney(cancelPayout.amount)}`}
          confirmLabel={t.cancelKhajnaPayout}
          onCancel={() => setCancelPayout(null)}
          onConfirm={() => {
            void (async () => {
              try {
                await api.voidKhajnaPayout(cancelPayout.id, t.cancelKhajnaPayout);
                setCancelPayout(null);
                await load();
                await onChanged();
              } catch (err) {
                setError(errorText(err, t));
                setCancelPayout(null);
              }
            })();
          }}
        />
      )}
      {photo && (
        <ReceiptPhotoDialog
          t={t}
          kind={photo.kind}
          targetId={photo.id}
          notify={notify}
          onClose={() => {
            setPhoto(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
