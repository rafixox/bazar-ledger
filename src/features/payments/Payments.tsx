import { useState } from "react";
import { api, type Party, type Payment } from "../../shared/api/client";
import { formatMoney, type MessageKey } from "../../shared/i18n/messages";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";

interface Props {
  t: Record<MessageKey, string>;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  payments: Payment[];
  onOpenProfile: (partyId: string) => void;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

export function Payments({ t, date, farmers, wholesalers, payments, onOpenProfile, onChanged, notify }: Props) {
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
            if (!selected) {
              notify(t.select, true);
              return;
            }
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
          <SearchableSelect
            label={`${t.farmer} / ${t.wholesaler}`}
            value={partyId}
            required
            placeholder={t.search}
            options={parties.filter((party) => party.active).map((party) => ({
              value: party.id,
              label: party.name,
              subtitle: `${party.code} · ${party.kind === "farmer" ? t.farmer : t.wholesaler} · ${formatMoney(party.balance)}`,
            }))}
            onChange={setPartyId}
          />
          <label>{t.amount}<input required inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
          <SearchableSelect
            label={t.method}
            value={method}
            searchable={false}
            options={[
              { value: "cash", label: "Cash" },
              { value: "bank", label: "Bank" },
              { value: "mobile_banking", label: "Mobile banking" },
              { value: "cheque", label: "Cheque" },
            ]}
            onChange={setMethod}
          />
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
          <SearchableSelect
            label={`${t.farmer} / ${t.wholesaler}`}
            value={openingPartyId}
            required
            placeholder={t.search}
            options={parties.filter((party) => party.active).map((party) => ({
              value: party.id,
              label: party.name,
              subtitle: `${party.code} · ${party.kind === "farmer" ? t.farmer : t.wholesaler} · ${formatMoney(party.balance)}`,
            }))}
            onChange={setOpeningPartyId}
          />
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
                <button type="button" className="ghost party-link" title={t.viewProfile} onClick={() => onOpenProfile(payment.party_id)}>{payment.party_name}</button>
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
