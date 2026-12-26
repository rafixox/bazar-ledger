import { useState, type ReactNode } from "react";
import { api, type Sale } from "../../shared/api/client";
import { formatMoney, type MessageKey } from "../../shared/i18n/messages";
import { SearchInput } from "../../shared/ui/SearchInput";
import { BanIcon, PencilIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  sales: Sale[];
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  onEdit: (sale: Sale) => void;
  onOpenProfile: (partyId: string) => void;
  headerAction?: ReactNode;
}

export function LiveLedger({ t, sales, onChanged, notify, onEdit, onOpenProfile, headerAction }: Props) {
  const [search, setSearch] = useState("");
  const filtered = sales.filter((sale) => {
    const haystack = `${sale.farmer_name} ${sale.wholesaler_name} ${sale.lines.map((line) => line.item_name).join(" ")}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  });

  async function voidSale(sale: Sale) {
    const reason = window.prompt(`${t.void}: ${sale.id.slice(0, 8)}`);
    if (reason === null) return;
    try {
      await api.voidSale(sale.id, reason);
      notify(`${t.voided}: ${sale.id.slice(0, 8)}`);
      await onChanged();
    } catch (error) {
      notify(String(error), true);
    }
  }

  return (
    <section className="panel ledger">
      <div className="panel-head">
        <h2>{t.liveLedger}</h2>
        <SearchInput label={t.search} placeholder={t.search} value={search} onChange={setSearch} />
        {headerAction}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t.date}</th><th>{t.farmer}</th><th>{t.wholesaler}</th><th>{t.item}</th>
              <th>{t.quantity}</th><th>{t.unitPrice}</th><th>{t.total}</th><th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((sale) => (
              <tr key={sale.id} className={sale.status === "voided" ? "voided" : ""}>
                <td>{sale.business_date}<br /><small>{new Date(sale.created_at).toLocaleTimeString()}</small></td>
                <td><button type="button" className="ghost party-link" title={t.viewProfile} onClick={() => onOpenProfile(sale.farmer_id)}>{sale.farmer_name}</button></td>
                <td><button type="button" className="ghost party-link" title={t.viewProfile} onClick={() => onOpenProfile(sale.wholesaler_id)}>{sale.wholesaler_name}</button></td>
                <td>{sale.lines.map((line) => line.item_name).join(", ")}</td>
                <td>{sale.lines.map((line) => `${line.quantity} ${line.unit_name}`).join(", ")}</td>
                <td>{sale.lines.map((line) => formatMoney(line.unit_price)).join(", ")}</td>
                <td><strong>{formatMoney(sale.total)}</strong><br /><small className={sale.status === "voided" ? "stamp voided" : "stamp"}>{sale.status === "voided" ? t.voided : t.posted}</small></td>
                <td>
                  {sale.status === "posted" && (
                    <>
                      <button className="ghost compact-action" onClick={() => onEdit(sale)}><PencilIcon size={13} />{t.edit}</button>
                      <button className="ghost danger compact-action" onClick={() => void voidSale(sale)}><BanIcon size={13} />{t.void}</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="empty">{t.noSalesYet}</p>}
      </div>
    </section>
  );
}
