import { useState, type ReactNode } from "react";
import { api, type Sale } from "../../shared/api/client";
import { errorText, formatMoney, type MessageKey } from "../../shared/i18n/messages";
import { ReasonDialog } from "../../shared/ui/ReasonDialog";
import { SearchInput } from "../../shared/ui/SearchInput";
import { useBusy } from "../../shared/ui/useBusy";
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

export function LiveLedger({
  t,
  sales,
  onChanged,
  notify,
  onEdit,
  onOpenProfile,
  headerAction,
}: Props) {
  const [search, setSearch] = useState("");
  const [voiding, setVoiding] = useState<Sale | null>(null);
  const { busy, run } = useBusy();
  const filtered = sales.filter((sale) => {
    const haystack =
      `${sale.farmer_name} ${sale.wholesaler_name} ${sale.note ?? ""} ${sale.lines.map((line) => line.item_name).join(" ")}`.toLowerCase();
    return haystack.includes(search.toLowerCase());
  });

  async function voidSale(sale: Sale, reason: string) {
    await run(async () => {
      try {
        await api.voidSale(sale.id, reason);
        notify(`${t.voided}: ${sale.id.slice(0, 8)}`);
        setVoiding(null);
        await onChanged();
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  return (
    <section className="panel ledger">
      <div className="panel-head">
        <h2>{t.liveLedger}</h2>
        <SearchInput
          label={t.search}
          placeholder={t.search}
          clearLabel={t.clear}
          value={search}
          onChange={setSearch}
        />
        {headerAction}
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t.date}</th>
              <th>{t.farmer}</th>
              <th>{t.wholesaler}</th>
              <th>{t.item}</th>
              <th>{t.quantity}</th>
              <th>{t.unitPrice}</th>
              <th>{t.total}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((sale) => (
              <tr key={sale.id} className={sale.status === "voided" ? "voided" : ""}>
                <td>
                  {sale.business_date}
                  <br />
                  <small>{new Date(sale.created_at).toLocaleTimeString()}</small>
                </td>
                <td>
                  <button
                    type="button"
                    className="ghost party-link"
                    title={t.viewProfile}
                    onClick={() => onOpenProfile(sale.farmer_id)}
                  >
                    {sale.farmer_name}
                  </button>
                </td>
                <td>
                  <button
                    type="button"
                    className="ghost party-link"
                    title={t.viewProfile}
                    onClick={() => onOpenProfile(sale.wholesaler_id)}
                  >
                    {sale.wholesaler_name}
                  </button>
                </td>
                <td>
                  {sale.lines.map((line) => line.item_name).join(", ")}
                  {sale.note && (
                    <>
                      <br />
                      <small>{sale.note}</small>
                    </>
                  )}
                </td>
                <td>
                  {sale.lines
                    .map((line) => `${line.quantity} ${line.unit_name}`)
                    .join(", ")}
                </td>
                <td>
                  {sale.lines.map((line) => formatMoney(line.unit_price)).join(", ")}
                </td>
                <td>
                  <strong>{formatMoney(sale.total)}</strong>
                  <br />
                  <small className={sale.status === "voided" ? "stamp voided" : "stamp"}>
                    {sale.status === "voided" ? t.voided : t.posted}
                  </small>
                </td>
                <td>
                  {sale.status === "posted" && (
                    <>
                      <button
                        className="ghost compact-action"
                        disabled={busy}
                        onClick={() => onEdit(sale)}
                      >
                        <PencilIcon size={13} />
                        {t.edit}
                      </button>
                      <button
                        className="ghost danger compact-action"
                        disabled={busy}
                        onClick={() => setVoiding(sale)}
                      >
                        <BanIcon size={13} />
                        {t.void}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <p className="empty">{t.noSalesYet}</p>}
      </div>
      {voiding && (
        <ReasonDialog
          t={t}
          title={`${t.void}: ${voiding.id.slice(0, 8)}`}
          reasonLabel={t.voidReason}
          busy={busy}
          onCancel={() => setVoiding(null)}
          onConfirm={({ reason }) => void voidSale(voiding, reason)}
        />
      )}
    </section>
  );
}
