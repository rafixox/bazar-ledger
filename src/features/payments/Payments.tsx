import { useState } from "react";
import { api, type Party, type Payment } from "../../shared/api/client";
import { formatMoney, type MessageKey } from "../../shared/i18n/messages";

interface Props {
  t: Record<MessageKey, string>;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  payments: Payment[];
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

export function Payments({ t, date, farmers, wholesalers, payments, onChanged, notify }: Props) {
  const [partyId, setPartyId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [openingPartyId, setOpeningPartyId] = useState("");
  const [openingAmount, setOpeningAmount] = useState("");
  const [openingReference, setOpeningReference] = useState("");
  const parties = [...farmers, ...wholesalers];
  const selected = parties.find((party) => party.id === partyId);

  async function run(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      notify(message);
      await onChanged();
    } catch (error) {
      notify(String(error), true);
    }
  }

  return (
    <div className="grid two">
      <section className="panel">
        <h2>{t.recordPayment}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!selected) return;
            void run(
              () =>
                api.recordPayment({
                  party_kind: selected.kind,
                  party_id: selected.id,
                  direction: selected.kind === "farmer" ? "paid_to_farmer" : "received_from_wholesaler",
                  amount,
                  method,
                  reference: reference || null,
                  business_date: date,
                }),
              `${selected.name}: ${formatMoney(amount)}`,
            );
            setAmount(""); setReference("");
          }}
        >
          <label>{t.farmer} / {t.wholesaler}
            <select required value={partyId} onChange={(event) => setPartyId(event.target.value)}>
              <option value="">{t.select}</option>
              {parties.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.name} ({party.kind === "farmer" ? t.farmer : t.wholesaler}) — {formatMoney(party.balance)}
                </option>
              ))}
            </select>
          </label>
          <label>{t.amount}<input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
          <label>{t.method}
            <select value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="cash">Cash</option>
              <option value="bank">Bank</option>
              <option value="mobile_banking">Mobile banking</option>
              <option value="cheque">Cheque</option>
            </select>
          </label>
          <label>{t.reference}<input value={reference} onChange={(event) => setReference(event.target.value)} /></label>
          <button className="primary" type="submit">{t.save}</button>
        </form>

        <h2>{t.openingBalance}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => api.openingBalance(openingPartyId, openingAmount, date, openingReference),
              t.openingBalance,
            );
            setOpeningAmount(""); setOpeningReference("");
          }}
        >
          <label>{t.farmer} / {t.wholesaler}
            <select required value={openingPartyId} onChange={(event) => setOpeningPartyId(event.target.value)}>
              <option value="">{t.select}</option>
              {parties.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
            </select>
          </label>
          <label>{t.amount}<input required inputMode="decimal" value={openingAmount} onChange={(event) => setOpeningAmount(event.target.value)} /></label>
          <label>{t.reference}<input value={openingReference} onChange={(event) => setOpeningReference(event.target.value)} /></label>
          <button className="primary" type="submit">{t.save}</button>
        </form>
      </section>

      <section className="panel">
        <h2>{t.payments}</h2>
        <ul className="rows">
          {payments.map((payment) => (
            <li key={payment.id} className={payment.status === "voided" ? "voided" : ""}>
              <span>
                <strong>{payment.party_name}</strong>
                <br /><small>{payment.business_date} · {payment.direction === "paid_to_farmer" ? t.paidToFarmer : t.receivedFromWholesaler} · {payment.method} · {payment.status === "voided" ? t.voided : t.posted}</small>
              </span>
              <span>
                <strong>{formatMoney(payment.amount)}</strong>
                {payment.status === "posted" && (
                  <>
                  <button
                    className="ghost"
                    onClick={() => {
                      const amount = window.prompt(t.amount, payment.amount);
                      if (amount === null) return;
                      const reason = window.prompt(t.editReason) ?? "";
                      void run(
                        () => api.editPayment(payment.id, amount, payment.method, payment.business_date, reason),
                        t.edit,
                      );
                    }}
                  >
                    {t.edit}
                  </button>
                  <button
                    className="ghost danger"
                    onClick={() => {
                      const reason = window.prompt(`${t.void}: ${payment.id.slice(0, 8)}`);
                      if (reason !== null) void run(() => api.voidPayment(payment.id, reason), t.voided);
                    }}
                  >
                    {t.void}
                  </button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
