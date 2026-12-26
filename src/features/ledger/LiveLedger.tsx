import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, isDesktop, type Item, type Sale } from "../../shared/api/client";
import { errorText, formatMoney, type Locale, type MessageKey } from "../../shared/i18n/messages";
import { formatBusinessDateTime, formatDisplayDate, formatDisplayTime, type DateFormatPreference, type TimeFormatPreference } from "../../shared/date/dateFormat";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { ReasonDialog } from "../../shared/ui/ReasonDialog";
import { SearchInput } from "../../shared/ui/SearchInput";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { useBusy } from "../../shared/ui/useBusy";
import { EmptyState } from "../../shared/ui/Section";
import { BanIcon, BookIcon, PencilIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  timeFormat?: TimeFormatPreference | undefined;
  refreshKey: number;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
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
              <th>{t.item}</th>
              <th className="num">{t.quantity}</th>
              <th className="num">{t.unitPrice}</th>
              <th className="num">{t.total}</th>
              <th aria-label={t.options}></th>
            </tr>
          </thead>
          <tbody>
            {sales.map((sale) => {
              const items = sale.lines.map((line) => line.item_name).join(", ");
              const quantities = sale.lines
                .map((line) => `${line.quantity} ${line.unit_name === "Kilogram" ? "kg" : line.unit_name}`)
                .join(", ");
              const prices = sale.lines
                .map((line) => formatMoney(line.unit_price))
                .join(", ");
              return (
                <tr key={sale.id} className={sale.status === "voided" ? "voided" : ""}>
                  <td
                    className="cell-date cell-datetime"
                    title={formatBusinessDateTime(sale.business_date, sale.created_at, locale, dateFormat, timeFormat)}
                  >
                    {formatDisplayDate(sale.business_date, locale, dateFormat)}
                    <small>{formatDisplayTime(sale.created_at, locale, timeFormat)}</small>
                  </td>
                  <td className="cell-name">
                    <button
                      type="button"
                      className="party-link"
                      title={`${sale.farmer_name}${sale.farmer_code ? ` ${sale.farmer_code}` : ""} · ${t.viewProfile}`}
                      onClick={() => onOpenProfile(sale.farmer_id)}
                    >
                      <span className="party-name">{sale.farmer_name}</span>
                      {sale.farmer_code && <small className="party-code">{sale.farmer_code}</small>}
                    </button>
                  </td>
                  <td className="cell-name">
                    <button
                      type="button"
                      className="party-link"
                      title={`${sale.wholesaler_name}${sale.wholesaler_code ? ` ${sale.wholesaler_code}` : ""} · ${t.viewProfile}`}
                      onClick={() => onOpenProfile(sale.wholesaler_id)}
                    >
                      <span className="party-name">{sale.wholesaler_name}</span>
                      {sale.wholesaler_code && (
                        <small className="party-code">{sale.wholesaler_code}</small>
                      )}
                    </button>
                  </td>
                  <td className="cell-item" title={sale.note ? `${items} · ${sale.note}` : items}>
                    {items}
                    {sale.note && <small> · {sale.note}</small>}
                  </td>
                  <td className="num cell-qty" title={quantities}>
                    {quantities}
                  </td>
                  <td className="num" title={prices}>
                    {prices}
                  </td>
                  <td className="num cell-total">
                    <strong>{formatMoney(sale.total)}</strong>{" "}
                    <small className={sale.status === "voided" ? "stamp voided" : "stamp"}>
                      {sale.status === "voided" ? t.voided : t.posted}
                    </small>
                  </td>
                  <td className="cell-actions">
                    {sale.status === "posted" && (
                      <span className="row-actions">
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
                      </span>
                    )}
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
      {voiding && (
        <ReasonDialog
          t={t}
          title={`${t.void}: ${voiding.id.slice(0, 8)}`}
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
