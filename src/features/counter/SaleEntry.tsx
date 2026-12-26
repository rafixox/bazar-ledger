import { useEffect, useState, type ReactNode } from "react";
import { api, type Item, type Party, type Sale, type Unit } from "../../shared/api/client";
import { formatMoney, type MessageKey } from "../../shared/i18n/messages";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";

interface LineDraft {
  itemId: string;
  unitId: string;
  quantity: string;
  unitPrice: string;
}

interface Props {
  t: Record<MessageKey, string>;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  onSaved: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  editing: Sale | null;
  onCancelEdit: () => void;
  headerAction?: ReactNode;
}

export function SaleEntry({ t, date, farmers, wholesalers, items, units, onSaved, notify, editing, onCancelEdit, headerAction }: Props) {
  const [farmerId, setFarmerId] = useState("");
  const [wholesalerId, setWholesalerId] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState<LineDraft[]>([
    { itemId: "", unitId: "", quantity: "", unitPrice: "" },
  ]);

  useEffect(() => {
    if (editing) {
      setFarmerId(editing.farmer_id);
      setWholesalerId(editing.wholesaler_id);
      setLines(
        editing.lines.map((line) => ({
          itemId: line.item_id,
          unitId: line.unit_id,
          quantity: line.quantity,
          unitPrice: line.unit_price,
        })),
      );
    }
  }, [editing]);

  useEffect(() => {
    if (!farmerId && farmers[0]) setFarmerId(farmers[0].id);
    if (!wholesalerId && wholesalers[0]) setWholesalerId(wholesalers[0].id);
  }, [farmers, wholesalers, farmerId, wholesalerId]);

  const total = lines.reduce((sum, line) => {
    const quantity = Number(line.quantity);
    const price = Number(line.unitPrice);
    return Number.isFinite(quantity) && Number.isFinite(price) ? sum + quantity * price : sum;
  }, 0);

  async function suggestPrice(index: number, line: LineDraft) {
    if (!line.itemId || !line.unitId || !wholesalerId || line.unitPrice) return;
    try {
      const suggested = await api.suggestedPrice(line.itemId, line.unitId, wholesalerId);
      if (suggested) {
        setLines((current) =>
          current.map((entry, entryIndex) =>
            entryIndex === index ? { ...entry, unitPrice: suggested.price } : entry,
          ),
        );
      }
    } catch {
      return;
    }
  }

  function updateLine(index: number, patch: Partial<LineDraft>) {
    setLines((current) => {
      const next = current.map((line, lineIndex) =>
        lineIndex === index ? { ...line, ...patch } : line,
      );
      const changed = next[index];
      if (changed) void suggestPrice(index, changed);
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!farmerId || !wholesalerId || lines.some((line) => !line.itemId || !line.unitId || !line.quantity)) {
      notify(t.select, true);
      return;
    }
    setSaving(true);
    try {
      const input = {
        farmer_id: farmerId,
        wholesaler_id: wholesalerId,
        business_date: editing?.business_date ?? date,
        note: note || null,
        lines: lines.map((line) => ({
          item_id: line.itemId,
          unit_id: line.unitId,
          quantity: line.quantity,
          unit_price: line.unitPrice || null,
        })),
      };
      const sale = editing
        ? await api.editSale(editing.id, input, window.prompt(t.editReason) ?? "")
        : await api.recordSale(input);
      notify(`${t.saveSale}: ${formatMoney(sale.total)} (${sale.id.slice(0, 8)})`);
      setLines([{ itemId: lines[0]?.itemId ?? "", unitId: lines[0]?.unitId ?? "", quantity: "", unitPrice: "" }]);
      setNote("");
      onCancelEdit();
      await onSaved();
    } catch (error) {
      notify(String(error), true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel entry" onSubmit={submit}>
      <div className="panel-head">
        <h2>{editing ? `${t.edit}: ${editing.id.slice(0, 8)}` : t.counter}</h2>
        {headerAction}
      </div>
      {(farmers.length === 0 || wholesalers.length === 0 || items.length === 0) && !editing && (
        <p className="hint setup-hint">{t.setupHint}</p>
      )}
      {editing && (
        <button type="button" className="ghost" onClick={onCancelEdit}>
          {t.cancelEdit}
        </button>
      )}
      <SearchableSelect
        label={t.farmer}
        value={farmerId}
        required
        autoFocus
        placeholder={t.search}
        options={farmers.filter((party) => party.active).map((party) => ({
          value: party.id,
          label: party.name,
          subtitle: formatMoney(party.balance),
        }))}
        onChange={setFarmerId}
      />
      <SearchableSelect
        label={t.wholesaler}
        value={wholesalerId}
        required
        placeholder={t.search}
        options={wholesalers.filter((party) => party.active).map((party) => ({
          value: party.id,
          label: party.name,
          subtitle: formatMoney(party.balance),
        }))}
        onChange={setWholesalerId}
      />
      {lines.map((line, index) => (
        <fieldset key={index} className="line">
          <legend>
            {t.item} {index + 1}
          </legend>
          <SearchableSelect
            label={t.item}
            value={line.itemId}
            required
            placeholder={t.search}
            options={items.filter((item) => item.active).map((item) => ({ value: item.id, label: item.name }))}
            onChange={(value) => updateLine(index, { itemId: value })}
          />
          <SearchableSelect
            label={t.unit}
            value={line.unitId}
            required
            placeholder={t.search}
            options={units.filter((unit) => unit.active).map((unit) => ({
              value: unit.id,
              label: unit.name,
              subtitle: unit.symbol,
            }))}
            onChange={(value) => updateLine(index, { unitId: value })}
          />
          <label>
            {t.quantity}
            <input required inputMode="decimal" value={line.quantity} onChange={(event) => updateLine(index, { quantity: event.target.value })} />
          </label>
          <label>
            {t.unitPrice}
            <input inputMode="decimal" value={line.unitPrice} onChange={(event) => updateLine(index, { unitPrice: event.target.value })} />
          </label>
          {lines.length > 1 && (
            <button type="button" className="ghost" onClick={() => setLines(lines.filter((_, lineIndex) => lineIndex !== index))}>
              {t.removeLine}
            </button>
          )}
        </fieldset>
      ))}
      <button
        type="button"
        className="ghost"
        onClick={() => setLines([...lines, { itemId: "", unitId: lines[0]?.unitId ?? "", quantity: "", unitPrice: "" }])}
      >
        + {t.addLine}
      </button>
      <label>
        {t.note}
        <input value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="total-row">
        <span>{t.total}</span>
        <strong>{formatMoney(total.toFixed(2))}</strong>
      </div>
      <button className="primary" disabled={saving} type="submit">
        {editing ? t.edit : t.saveSale}
      </button>
    </form>
  );
}
