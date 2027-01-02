import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, isDesktop, type Item, type Sale, type StoreProfile } from "../../shared/api/client";
import { errorText, formatMoney, formatQuantity, type Locale, type MessageKey } from "../../shared/i18n/messages";
import { formatBusinessDateTime, formatDisplayDate, formatDisplayTime, type DateFormatPreference, type TimeFormatPreference } from "../../shared/date/dateFormat";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { ReceiptPhotoDialog } from "../../shared/party/ReceiptPhotoDialog";
import { ReasonDialog } from "../../shared/ui/ReasonDialog";
import { fill } from "../../shared/ui/ConfirmDialog";
import { SearchInput } from "../../shared/ui/SearchInput";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { useBusy } from "../../shared/ui/useBusy";
import { EmptyState } from "../../shared/ui/Section";
import { BanIcon, BookIcon, CameraIcon, CopyIcon, PencilIcon } from "../../shared/ui/icons";
import { copyText, saleReceiptText } from "../../shared/receipt/receiptText";
import { PartyIdentity } from "../../shared/party/PartyAvatar";
import {
  commissionDetailLabel,
  commissionModeLabel,
} from "../../shared/arot/commission";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  refreshKey: number;
  store?: StoreProfile | null | undefined;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
  onEdit: (sale: Sale) => void;
  onOpenProfile: (partyId: string) => void;
  headerAction?: ReactNode;
}

export function LiveLedger({
  t,
  locale = "en",
  dateFormat,
  timeFormat,
  refreshKey,
  store,
  onChanged,
  notify,
  onEdit,
  onOpenProfile,
  headerAction,
}: Props) {
  const [search, setSearch] = useState("");
  const [itemId, setItemId] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sales, setSales] = useState<Sale[]>([]);
  const [total, setTotal] = useState(0);
  const [voiding, setVoiding] = useState<Sale | null>(null);
  const [receiptFor, setReceiptFor] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const seq = useRef(0);

  useEffect(() => {
    if (!isDesktop()) return;
    api
      .listItems("")
      .then((result) => setItems(result.filter((item) => item.active)))
      .catch(() => undefined);
  }, [refreshKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isDesktop()) return;
    const current = ++seq.current;
    api
      .listSales(null, debounced, itemId || null, pageSize, page * pageSize)
      .then((result) => {
        if (seq.current !== current) return;
        if (result.items.length === 0 && result.total > 0 && page > 0) {
          setPage(clampPage(page - 1, result.total, pageSize));
          return;
        }
        setSales(result.items);
        setTotal(result.total);
      })
      .catch((error: unknown) => {
        if (seq.current === current) notify(errorText(error, t), true);
      });
  }, [debounced, itemId, page, pageSize, refreshKey, notify, t]);

  async function voidSale(sale: Sale, reason: string) {
    await run(async () => {
      try {
        await api.voidSale(sale.id, reason);
        notify(fill(t.saleCancelledMessage, { farmer: sale.farmer_name, amount: formatMoney(sale.total) }));
        setVoiding(null);
        await onChanged();
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  return (
    <section className="panel ledger">
      <div className="panel-head compact-head">
        <h2 className="with-icon"><BookIcon size={18} />{t.liveLedger}</h2>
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
        <div className="ledger-item-filter">
          <SearchableSelect
            label={t.filterByItem}
            value={itemId}
            options={items.map((item) => ({ value: item.id, label: item.name }))}
            placeholder={t.allItems}
            emptyText={t.noItemsPicker}
            noMatchText={t.noMatch}
            clearable
            clearLabel={t.clear}
            optionsLabel={t.options}
            onChange={(value) => {
              setItemId(value);
              setPage(0);
            }}
          />
        </div>
        {headerAction}
      </div>
      <div className="table-wrap ledger-wrap">
        {sales.length > 0 && (
        <table className="ledger-table">
          <thead>
            <tr>
              <th>{t.dateTime}</th>
              <th>{t.farmer}</th>
              <th>{t.wholesaler}</th>
              <th>{t.item} · {t.quantity} · {t.unitPrice}</th>
              <th className="num">{t.total}</th>
              <th aria-label={t.options}></th>
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => {
              return (
                <tr key={sale.id} className={sale.status === "voided" ? "voided" : ""}>
                  <td
                    className="cell-date cell-datetime"
                    title={formatBusinessDateTime(sale.business_date, sale.created_at, locale, dateFormat, timeFormat)}
                  >
                    <span className="cell-date-main">{formatDisplayDate(sale.business_date, locale, dateFormat)}</span>
                    <small>{formatDisplayTime(sale.created_at, locale, timeFormat)}</small>
                  </td>
                  <td className="cell-name" data-label={t.farmer}>
                    <PartyIdentity
                      partyId={sale.farmer_id}
                      name={sale.farmer_name}
                      code={sale.farmer_code}
                      hasPhoto={sale.farmer_has_photo}
                      title={`${sale.farmer_name}${sale.farmer_code ? ` ${sale.farmer_code}` : ""} · ${t.viewProfile}`}
                      onClick={() => onOpenProfile(sale.farmer_id)}
                    />
                  </td>
                  <td className="cell-name" data-label={t.wholesaler}>
                    <PartyIdentity
                      partyId={sale.wholesaler_id}
                      name={sale.wholesaler_name}
                      code={sale.wholesaler_code}
                      hasPhoto={sale.wholesaler_has_photo}
                      title={`${sale.wholesaler_name}${sale.wholesaler_code ? ` ${sale.wholesaler_code}` : ""} · ${t.viewProfile}`}
                      onClick={() => onOpenProfile(sale.wholesaler_id)}
                    />
                  </td>
                  <td className="cell-lines" data-label={t.item}>
                    {sale.lines.map((line) => (
                      <span className="ledger-line" key={line.id}>
                        <span className="ledger-line-item">{line.item_name}</span>
                        <span className="ledger-line-math">
                          {formatQuantity(line.quantity)} {line.unit_name === "Kilogram" ? "kg" : line.unit_name}
                          {" × "}
                          {formatMoney(line.unit_price)}
                          {" = "}
                          <strong>{formatMoney(line.line_total)}</strong>
                          {sale.commission_mode !== "full_sale" &&
                          Number(line.commission_amount ?? 0) > 0
                            ? ` · ${t.commission} ${formatMoney(line.commission_amount ?? "0")}${commissionDetailLabel(t, line.commission_basis, line.commission_rate, line.commission_source)} · ${t.farmerNet} ${formatMoney(String(Number(line.line_total) - Number(line.commission_amount ?? 0)))}`
                            : ""}
                        </span>
                      </span>
                    ))}
                    {(Number(sale.total_kg ?? 0) > 0 || Number(sale.commission_total ?? 0) > 0 || Number(sale.khajna_total ?? 0) > 0) && (
                      <small className="ledger-note ledger-facts">
                        {Number(sale.total_kg ?? 0) > 0 && <span>{formatQuantity(sale.total_kg ?? "0")} {t.kg}</span>}
                        {Number(sale.commission_total ?? 0) > 0 && (
                          <span>{t.commission} ({commissionModeLabel(t, sale.commission_mode)}){sale.commission_mode === "full_sale" ? commissionDetailLabel(t, sale.commission_basis, sale.commission_rate, sale.commission_source) : ""} {formatMoney(sale.commission_total ?? "0")}</span>
                        )}
                        {Number(sale.commission_total ?? 0) > 0 && <span>{t.farmerNet} {formatMoney(sale.farmer_net_total ?? sale.total)}</span>}
                        {Number(sale.khajna_total ?? 0) > 0 && <span>{t.khajna} {formatMoney(sale.khajna_total ?? "0")}</span>}
                        {Number(sale.khajna_total ?? 0) > 0 && <span>{t.wholesalerTotal} {formatMoney(sale.wholesaler_total ?? sale.total)}</span>}
                      </small>
                    )}
                    {sale.note && <small className="ledger-note">{sale.note}</small>}
                  </td>
                  <td className="num cell-total" data-label={t.total}>
                    <strong className="cell-total-amount">{formatMoney(sale.total)}</strong>
                    <small className={sale.status === "voided" ? "stamp voided" : "stamp"} title={sale.revision > 1 ? t.edited : undefined}>
                      {sale.status === "voided" ? t.voided : t.posted}
                      {sale.revision > 1 ? ` · ${t.edited}` : ""}
                    </small>
                  </td>
                  <td className="cell-actions">
                    <span className="row-actions">
                      <button
                        type="button"
                        className="ghost icon-only"
                        aria-label={t.copyReceipt}
                        title={t.copyReceipt}
                        disabled={busy}
                        onClick={() => {
                          void copyText(saleReceiptText(sale, { t, locale, dateFormat, timeFormat, store })).then((ok) =>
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
                        onClick={() => setReceiptFor(sale.id)}
                      >
                        <CameraIcon size={14} />
                      </button>
                      {sale.status === "posted" && (
                        <>
                          <button
                            type="button"
                            className="ghost icon-only"
                            aria-label={t.edit}
                            title={t.edit}
                            disabled={busy}
                            onClick={() => onEdit(sale)}
                          >
                            <PencilIcon size={14} />
                          </button>
                          <button
                            type="button"
                            className="ghost danger icon-only"
                            aria-label={t.void}
                            title={t.void}
                            disabled={busy}
                            onClick={() => setVoiding(sale)}
                          >
                            <BanIcon size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        )}
        {sales.length === 0 && (
          <EmptyState
            icon={<BookIcon size={18} />}
            title={t.liveLedger}
            text={search || itemId ? t.noMatchingSales : t.noSalesYet}
            actionLabel={search || itemId ? t.clearFilters : t.newSale}
            onAction={
              search || itemId
                ? () => { setSearch(""); setItemId(""); setPage(0); }
                : () => document.querySelector<HTMLInputElement>(".counter-layout .picker-input")?.focus()
            }
          />
        )}
      </div>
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
        {receiptFor && (
          <ReceiptPhotoDialog t={t} kind="receipt_sale" targetId={receiptFor} notify={notify} onClose={() => setReceiptFor(null)} />
        )}
      {voiding && (
        <ReasonDialog
          t={t}
          title={t.cancelSale}
          body={fill(t.cancelSaleBody, { farmer: voiding.farmer_name, wholesaler: voiding.wholesaler_name, amount: formatMoney(voiding.total) })}
          confirmLabel={t.cancelSale}
          reasonLabel={t.voidReason}
          danger
          busy={busy}
          onCancel={() => setVoiding(null)}
          onConfirm={({ reason }) => void voidSale(voiding, reason)}
        />
      )}
    </section>
  );
}
