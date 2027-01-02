import { useState } from "react";
import { api, type Party, type Sale } from "../../shared/api/client";
import {
  addMoneyAmounts,
  balanceAfterFarmerPayment,
} from "../../shared/arot/commission";
import type { DateFormatPreference } from "../../shared/date/dateFormat";
import {
  errorText,
  formatMoney,
  formatQuantity,
  methodLabel,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { partyBalanceLabel, partyOption } from "../../shared/party/partyBalance";
import { DatePicker } from "../../shared/ui/DatePicker";
import { InputDialog } from "../../shared/ui/InputDialog";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { TextField } from "../../shared/validation/Field";
import { useValidation } from "../../shared/validation/useValidation";
import {
  maxLength,
  parseDecimalInputSafe,
  positiveDecimal,
  requiredSelect,
  type FieldErrors,
} from "../../shared/validation/validation";

const METHODS = ["cash", "bank", "mobile_banking", "cheque"] as const;

export interface PostSalePaymentContext {
  sale: Sale;
  farmerBalanceBeforeSale: string;
}

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  mode: "pay" | "advance";
  context: PostSalePaymentContext;
  farmers: Party[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

/**
 * Farmer money right after a sale. Pay farmer now is prefilled with
 * this sale's farmer net; Add advance payment can choose any farmer.
 * Both save through the same Rust payment ledger as Payments, so
 * balances, profile, due list, and reports move together. No raw
 * internal id is shown: names and F/W business codes only.
 */
export function PostSalePaymentDialog({
  t,
  locale,
  dateFormat,
  mode,
  context,
  farmers,
  onClose,
  onSaved,
  notify,
}: Props) {
  const { sale } = context;
  const farmerNet = sale.farmer_net_total ?? sale.total;
  const dueAfterSale = addMoneyAmounts(context.farmerBalanceBeforeSale, farmerNet);
  const [farmerId, setFarmerId] = useState(sale.farmer_id);
  const [amount, setAmount] = useState(mode === "pay" ? farmerNet : "");
  const [method, setMethod] = useState(
    () => localStorage.getItem("bazar-ledger-payment-method") ?? "cash",
  );
  const [paymentDate, setPaymentDate] = useState(sale.business_date);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const validation = useValidation(["farmer", "amount", "method", "reference"]);

  const selectedFarmer =
    mode === "pay"
      ? farmers.find((party) => party.id === sale.farmer_id)
      : farmers.find((party) => party.id === farmerId);
  const farmerName = mode === "pay" ? sale.farmer_name : (selectedFarmer?.name ?? "");
  const farmerCode = mode === "pay" ? sale.farmer_code : selectedFarmer?.code;
  const currentBalance =
    mode === "pay" ? dueAfterSale : (selectedFarmer?.balance ?? "0.00");
  const typedAmount = parseDecimalInputSafe(amount);
  const balanceAfter =
    typedAmount !== null && typedAmount > 0
      ? balanceAfterFarmerPayment(currentBalance, amount)
      : null;
  const amountWarning =
    typedAmount !== null && typedAmount > 0
      ? Number(currentBalance) > 0 && typedAmount > Number(currentBalance)
        ? t.valOverpayWarning
        : Number(currentBalance) <= 0
          ? t.valAdvanceWarning
          : undefined
      : undefined;

  const errors: FieldErrors = {
    farmer: mode === "advance" ? requiredSelect(farmerId, "valSelectFarmer") : undefined,
    amount: positiveDecimal(amount, "valEnterAmount", "valAmountPositive"),
    method: requiredSelect(method, "valSelectMethod"),
    reference: maxLength(reference, 200, "valTextTooLong"),
  };

  async function save() {
    if (busy) return;
    if (!validation.attempt(errors)) {
      notify(t.valCheckFields, true);
      return;
    }
    setBusy(true);
    try {
      const payment = await api.recordPayment({
        party_kind: "farmer",
        party_id: mode === "pay" ? sale.farmer_id : farmerId,
        direction: "paid_to_farmer",
        amount,
        method,
        reference: reference.trim() || null,
        business_date: paymentDate,
      });
      notify(
        `${mode === "pay" ? t.paymentSaved : t.advancePaymentSaved}: ${farmerName} · ${formatMoney(payment.amount)}`,
      );
      onClose();
      await onSaved();
    } catch (error) {
      notify(errorText(error, t), true);
    } finally {
      setBusy(false);
    }
  }

  const itemsSummary = sale.lines
    .map(
      (line) =>
        `${line.item_name} ${formatQuantity(line.quantity)} ${line.unit_name === "Kilogram" ? "kg" : line.unit_name}`,
    )
    .join(", ");

  return (
    <InputDialog
      t={t}
      className={`post-sale-payment-dialog post-sale-${mode}`}
      title={mode === "pay" ? t.payFarmerNow : t.addAdvancePayment}
      subtitle={
        mode === "pay"
          ? `${sale.farmer_name}${sale.farmer_code ? ` · ${sale.farmer_code}` : ""}`
          : t.advancePaymentHelp
      }
      primaryLabel={
        farmerName
          ? `${t.savePaymentTo} ${farmerName}`
          : mode === "pay"
            ? t.payFarmerNow
            : t.addAdvancePayment
      }
      busy={busy}
      formRef={validation.formRef}
      onCancel={onClose}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      {mode === "advance" && (
        <SearchableSelect
          label={t.farmer}
          emptyText={t.noFarmersPicker}
          noMatchText={t.noMatch}
          value={farmerId}
          required
          placeholder={t.search}
          clearLabel={t.clear}
          optionsLabel={t.options}
          options={farmers
            .filter((party) => party.active || party.id === farmerId)
            .map((party) => partyOption(t, party))}
          field="farmer"
          error={validation.visible(errors, t, "farmer")}
          onBlur={() => validation.touch("farmer")}
          onChange={setFarmerId}
        />
      )}

      <dl className="post-sale-summary">
        {mode === "pay" ? (
          <>
            <div>
              <dt>{t.wholesaler}</dt>
              <dd>
                {sale.wholesaler_name}
                {sale.wholesaler_code ? ` · ${sale.wholesaler_code}` : ""}
              </dd>
            </div>
            <div className="post-sale-items">
              <dt>{t.items}</dt>
              <dd>{itemsSummary}</dd>
            </div>
            <div>
              <dt>{t.grossTotal}</dt>
              <dd>{formatMoney(sale.total)}</dd>
            </div>
            <div>
              <dt>{t.commission}</dt>
              <dd>{formatMoney(sale.commission_total ?? "0")}</dd>
            </div>
            <div>
              <dt>{t.farmerNet}</dt>
              <dd>{formatMoney(farmerNet)}</dd>
            </div>
            <div>
              <dt>{t.farmerDueBeforeSale}</dt>
              <dd>{partyBalanceLabel(t, "farmer", context.farmerBalanceBeforeSale)}</dd>
            </div>
            <div>
              <dt>{t.farmerDueAfterSale}</dt>
              <dd>{partyBalanceLabel(t, "farmer", dueAfterSale)}</dd>
            </div>
          </>
        ) : (
          <div>
            <dt>{t.currentFarmerBalance}</dt>
            <dd>
              {selectedFarmer
                ? `${farmerName}${farmerCode ? ` · ${farmerCode}` : ""} — ${partyBalanceLabel(t, "farmer", currentBalance)}`
                : t.farmer}
            </dd>
          </div>
        )}
        {balanceAfter !== null && (
          <div>
            <dt>
              {Number(balanceAfter) > 0
                ? t.dueLeftAfter
                : Number(balanceAfter) === 0
                  ? t.fullySettledAfter
                  : t.advanceAfter}
            </dt>
            <dd>{partyBalanceLabel(t, "farmer", balanceAfter)}</dd>
          </div>
        )}
      </dl>

      <TextField
        label={t.amount}
        required
        inputMode="decimal"
        numeric="money"
        field="amount"
        error={validation.visible(errors, t, "amount")}
        warning={amountWarning}
        value={amount}
        onBlur={() => validation.touch("amount")}
        onChange={setAmount}
      />

      <div>
        <span className="field-label-row">
          <span>
            {t.method} <span aria-hidden="true">*</span>
          </span>
        </span>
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
      </div>

      <div className="post-sale-date-note">
        <DatePicker
          label={t.paymentDate}
          value={paymentDate}
          onChange={setPaymentDate}
          locale={locale}
          dateFormat={dateFormat}
          todayLabel={t.today}
          previousMonthLabel={t.previousMonth}
          nextMonthLabel={t.nextMonth}
          previousYearLabel={t.previousYear}
          nextYearLabel={t.nextYear}
        />
        <TextField
          label={mode === "pay" ? t.reference : t.noteReceiptOptional}
          field="reference"
          error={validation.visible(errors, t, "reference")}
          value={reference}
          onBlur={() => validation.touch("reference")}
          onChange={setReference}
        />
      </div>
    </InputDialog>
  );
}
