import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  api,
  type Item,
  type Party,
  type PartyKind,
  type Sale,
  type SalePreview,
  type Unit,
} from "../../shared/api/client";
import {
  errorText,
  formatCount,
  formatMoney,
  formatQuantity,
  parseDecimalInput,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import { ReasonDialog } from "../../shared/ui/ReasonDialog";
import { ConfirmDialog, fill } from "../../shared/ui/ConfirmDialog";
import { useModalFocus } from "../../shared/ui/useModalFocus";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { LeafIcon, PlusIcon, ScaleIcon, StoreIcon, TagIcon, XIcon } from "../../shared/ui/icons";
import { Enrollment } from "../master-data/Enrollment";
import type { DateFormatPreference } from "../../shared/date/dateFormat";
import { partyOption } from "../../shared/party/partyBalance";
import { commissionDetailLabel } from "../../shared/arot/commission";
import { InputDialog } from "../../shared/ui/InputDialog";
import { TextField } from "../../shared/validation/Field";
import { useValidation } from "../../shared/validation/useValidation";
import {
  fieldForRustError,
  maxLength,
  positiveDecimal,
  requiredSelect,
  requiredText,
  type FieldErrors,
} from "../../shared/validation/validation";

interface LineDraft {
  id: number;
  itemId: string;
  unitId: string;
  quantity: string;
  unitPrice: string;
  manualPrice: boolean;
  suggestedPrice: boolean;
}

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  onSaved: () => Promise<void>;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
  editing: Sale | null;
  onCancelEdit: () => void;
  headerAction?: ReactNode;
}

let nextLineId = 1;
function newLine(partial: Partial<LineDraft> = {}): LineDraft {
  return {
    id: nextLineId++,
    itemId: "",
    unitId: "",
    quantity: "",
    unitPrice: "",
    manualPrice: false,
    suggestedPrice: false,
    ...partial,
  };
}

export function SaleEntry({
  t,
  locale = "en",
  dateFormat,
  date,
  farmers,
  wholesalers,
  items,
  units,
  onSaved,
  notify,
  editing,
  onCancelEdit,
  headerAction,
}: Props) {
  const [farmerId, setFarmerId] = useState("");
  const [wholesalerId, setWholesalerId] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [quickEnroll, setQuickEnroll] = useState<PartyKind | null>(null);
  const [quickEnrollName, setQuickEnrollName] = useState("");
  const [addKind, setAddKind] = useState<"item" | "unit" | null>(null);
  const [addLineId, setAddLineId] = useState<number | null>(null);
  const [addName, setAddName] = useState("");
  const [addSymbol, setAddSymbol] = useState("");
  const addValidation = useValidation(["name", "symbol"]);
  const addErrors: FieldErrors = {
    name: requiredText(addName, "valEnterName"),
    symbol: addKind === "unit" ? requiredText(addSymbol, "valEnterSymbol") : undefined,
  };
  const [editReasonOpen, setEditReasonOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmRemoveLine, setConfirmRemoveLine] = useState<number | null>(null);
  const [lines, setLines] = useState<LineDraft[]>([newLine()]);
  const [manualCommission, setManualCommission] = useState("");
  const [manualReason, setManualReason] = useState("");
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustError, setAdjustError] = useState("");
  const [preview, setPreview] = useState<SalePreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const suggestSeq = useRef(new Map<number, number>());
  const [serverField, setServerField] = useState<string | undefined>(undefined);
  const validation = useValidation([
    "farmer",
    "wholesaler",
    ...lines.flatMap((line) => [
      `item-${line.id}`,
      `unit-${line.id}`,
      `quantity-${line.id}`,
      `unitPrice-${line.id}`,
    ]),
    "note",
    "manualCommission",
    "manualReason",
  ]);
  const errors: FieldErrors = {
    farmer: requiredSelect(farmerId, "valSelectFarmer"),
    wholesaler: requiredSelect(wholesalerId, "valSelectWholesaler"),
    note: maxLength(note, 500, "valNoteTooLong"),
    manualReason:
      manualCommission.trim() && !manualReason.trim()
        ? "valManualReasonRequired"
        : undefined,
  };
  for (const line of lines) {
    errors[`item-${line.id}`] = requiredSelect(line.itemId, "valSelectItem");
    errors[`unit-${line.id}`] = requiredSelect(line.unitId, "valSelectUnit");
    errors[`quantity-${line.id}`] = positiveDecimal(
      line.quantity,
      "valEnterQuantity",
      "valQuantityPositive",
      "quantity",
    );
    errors[`unitPrice-${line.id}`] = positiveDecimal(
      line.unitPrice,
      "valEnterPrice",
      "valPricePositive",
    );
  }
  if (serverField && !errors[serverField]) {
    errors[serverField] = "valCheckFields";
  }
  const fieldError = (field: string) => validation.visible(errors, t, field);

  function focusField(field: string) {
    window.setTimeout(() => {
      document
        .querySelector<HTMLInputElement>(`[data-field="${field}"] input`)
        ?.focus();
    }, 0);
  }

  function openQuickEnroll(kind: PartyKind, name?: string) {
    setQuickEnrollName(name ?? "");
    setQuickEnroll(kind);
  }

  function closeQuickEnroll() {
    const kind = quickEnroll;
    setQuickEnroll(null);
    if (kind) focusField(kind);
  }

  function openAdd(kind: "item" | "unit", lineId: number, name?: string) {
    setAddName(name ?? "");
    setAddSymbol("");
    setAddKind(kind);
    setAddLineId(lineId);
  }

  const quickEnrollPanelRef = useModalFocus<HTMLDivElement>(closeQuickEnroll, quickEnroll !== null);
  const addPanelRef = useModalFocus<HTMLDivElement>(closeAdd, addKind !== null);

  function closeAdd() {
    const kind = addKind;
    const lineId = addLineId;
    setAddKind(null);
    if (kind && lineId !== null) focusField(`${kind}-${lineId}`);
  }

  useEffect(() => {
    if (editing) {
      setFarmerId(editing.farmer_id);
      setWholesalerId(editing.wholesaler_id);
      setNote(editing.note ?? "");
      setManualCommission(editing.commission_override_amount ?? "");
      setManualReason(editing.commission_override_reason ?? "");
      setLines(
        editing.lines.map((line) =>
          newLine({
            itemId: line.item_id,
            unitId: line.unit_id,
            quantity: line.quantity,
            unitPrice: line.unit_price,
            manualPrice: true,
            suggestedPrice: false,
          }),
        ),
      );
    }
  }, [editing]);

  // Never pre-select money parties (audit P0): the operator chooses
  // farmer and wholesaler for every sale.

  useEffect(() => {
    if (!quickEnroll) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        const kind = quickEnroll;
        setQuickEnroll(null);
        window.setTimeout(() => {
          document
            .querySelector<HTMLInputElement>(`[data-field="${kind}"] input`)
            ?.focus();
        }, 0);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickEnroll]);

  const total = lines.reduce((sum, line) => {
    const quantity = parseDecimalInput(line.quantity);
    const price = parseDecimalInput(line.unitPrice);
    return Number.isFinite(quantity) && Number.isFinite(price)
      ? sum + quantity * price
      : sum;
  }, 0);

  useEffect(() => {
    const ready =
      farmerId &&
      wholesalerId &&
      lines.every((line) => line.itemId && line.unitId && line.quantity && line.unitPrice);
    if (!ready) {
      setPreview(null);
      setPreviewError("");
      return;
    }
    let live = true;
    const timer = window.setTimeout(() => {
      void api
        .previewSale({
          farmer_id: farmerId,
          wholesaler_id: wholesalerId,
          business_date: date,
          note: note.trim() || null,
          lines: lines.map((line) => ({
            item_id: line.itemId,
            unit_id: line.unitId,
            quantity: line.quantity,
            unit_price: line.unitPrice.trim() || null,
          })),
          editing_sale_id: editing?.id ?? null,
          commission_mode: null,
          commission_override_amount: manualCommission.trim() || null,
          commission_override_reason: manualReason.trim() || null,
        })
        .then((result) => {
          if (!live) return;
          setPreview(result);
          setPreviewError("");
        })
        .catch((error: unknown) => {
          if (!live) return;
          setPreview(null);
          setPreviewError(errorText(error, t));
        });
    }, 250);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [farmerId, wholesalerId, lines, date, note, editing, manualCommission, manualReason, t]);

  async function suggestPrice(line: LineDraft, forWholesalerId: string) {
    if (!line.itemId || !line.unitId || !forWholesalerId || line.manualPrice) return;
    const seq = (suggestSeq.current.get(line.id) ?? 0) + 1;
    suggestSeq.current.set(line.id, seq);
    try {
      const suggested = await api.suggestedPrice(
        line.itemId,
        line.unitId,
        forWholesalerId,
      );
      if (suggestSeq.current.get(line.id) !== seq) return;
      setLines((current) =>
        current.map((entry) =>
          entry.id === line.id &&
          !entry.manualPrice &&
          entry.itemId === line.itemId &&
          entry.unitId === line.unitId
            ? { ...entry, unitPrice: suggested?.price ?? "", suggestedPrice: Boolean(suggested?.price) }
            : entry,
        ),
      );
    } catch {
      return;
    }
  }

  function updateLine(id: number, patch: Partial<LineDraft>) {
    const current = lines.find((line) => line.id === id);
    if (!current) return;
    const changed = { ...current, ...patch };
    if (
      (patch.itemId !== undefined && patch.itemId !== current.itemId) ||
      (patch.unitId !== undefined && patch.unitId !== current.unitId)
    ) {
      if (!changed.manualPrice) { changed.unitPrice = ""; changed.suggestedPrice = false; }
    }
    setLines((entries) =>
      entries.map((entry) => (entry.id === id ? changed : entry)),
    );
    if (patch.itemId !== undefined || patch.unitId !== undefined) {
      void suggestPrice(changed, wholesalerId);
    }
  }

  function changeWholesaler(value: string) {
    setWholesalerId(value);
    for (const line of lines) {
      if (!line.manualPrice) {
        void suggestPrice({ ...line, unitPrice: "" }, value);
      }
    }
    setLines((entries) =>
      entries.map((entry) =>
        entry.manualPrice ? entry : { ...entry, unitPrice: "", suggestedPrice: false },
      ),
    );
  }

  async function save(reason?: string) {
    if (savingRef.current) return;
    if (!validation.attempt(errors)) {
      notify(t.valCheckFields, true);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const input = {
        farmer_id: farmerId,
        wholesaler_id: wholesalerId,
        business_date: date,
        note: note.trim() || null,
        lines: lines.map((line) => ({
          item_id: line.itemId,
          unit_id: line.unitId,
          quantity: line.quantity,
          unit_price: line.unitPrice.trim() || null,
        })),
        editing_sale_id: editing?.id ?? null,
        commission_mode: null,
        commission_override_amount: manualCommission.trim() || null,
        commission_override_reason: manualReason.trim() || null,
      };
      const sale = editing
        ? await api.editSale(editing.id, input, reason ?? "")
        : await api.recordSale(input);
      notify(`${t.saveSale}: ${formatMoney(sale.total)} (${sale.id.slice(0, 8)})`);
      const kept = newLine({
        itemId: lines[0]?.itemId ?? "",
        unitId: lines[0]?.unitId ?? "",
      });
      setLines([kept]);
      setNote("");
      setManualCommission("");
      setManualReason("");
      setPreview(null);
      setServerField(undefined);
      validation.reset();
      setEditReasonOpen(false);
      onCancelEdit();
      await onSaved();
      void suggestPrice(kept, wholesalerId);
    } catch (error) {
      const mapped = fieldForRustError(error);
      if (mapped) {
        const lineId = lines[0]?.id;
        setServerField(
          ["item", "unit", "quantity", "unitPrice"].includes(mapped) && lineId
            ? `${mapped}-${lineId}`
            : mapped,
        );
      }
      notify(errorText(error, t), true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const editDirty = Boolean(
    editing &&
      (farmerId !== editing.farmer_id ||
        wholesalerId !== editing.wholesaler_id ||
        note !== (editing.note ?? "") ||
        manualCommission !== (editing.commission_override_amount ?? "") ||
        manualReason !== (editing.commission_override_reason ?? "") ||
        lines.length !== editing.lines.length ||
        lines.some((line, index) => {
          const original = editing.lines[index];
          return (
            !original ||
            line.itemId !== original.item_id ||
            line.unitId !== original.unit_id ||
            line.quantity !== original.quantity ||
            line.unitPrice !== original.unit_price
          );
        })),
  );

  function cancelEdit() {
    if (editDirty) setConfirmDiscard(true);
    else onCancelEdit();
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (editing && !validation.attempt(errors)) {
      notify(t.valCheckFields, true);
      return;
    }
    if (editing) {
      setEditReasonOpen(true);
      return;
    }
    void save();
  }

  return (
    <>
      <form className="panel entry" noValidate ref={validation.formRef} onSubmit={submit}>
        <div className="panel-head">
          <h2 className="with-icon"><ScaleIcon size={18} />{editing ? t.editSale : t.newSale}</h2>
          {headerAction}
        </div>
        <SearchableSelect
          label={t.farmer}
          emptyText={t.noFarmersPicker}
          noMatchText={t.noMatch}
          emptyActionLabel={t.enrollFarmer}
          onEmptyAction={() => openQuickEnroll("farmer")}
          value={farmerId}
          required
          autoFocus
          placeholder={t.search}
          clearLabel={t.clear}
          optionsLabel={t.options}
          options={farmers.filter((party) => party.active).map((party) => partyOption(t, party))}
          addLabel={t.enrollFarmer}
          addText={t.add}
          onAdd={(name) => openQuickEnroll("farmer", name)}
          onCreate={(name) => openQuickEnroll("farmer", name)}
          field="farmer"
          error={fieldError("farmer")}
          onBlur={() => validation.touch("farmer")}
          onChange={(value) => { setFarmerId(value); setServerField(undefined); }}
        />
        <SearchableSelect
          label={t.wholesaler}
          emptyText={t.noWholesalersPicker}
          noMatchText={t.noMatch}
          emptyActionLabel={t.enrollWholesaler}
          onEmptyAction={() => openQuickEnroll("wholesaler")}
          value={wholesalerId}
          required
          placeholder={t.search}
          clearLabel={t.clear}
          optionsLabel={t.options}
          options={wholesalers.filter((party) => party.active).map((party) => partyOption(t, party))}
          addLabel={t.enrollWholesaler}
          addText={t.add}
          onAdd={(name) => openQuickEnroll("wholesaler", name)}
          onCreate={(name) => openQuickEnroll("wholesaler", name)}
          field="wholesaler"
          error={fieldError("wholesaler")}
          onBlur={() => validation.touch("wholesaler")}
          onChange={changeWholesaler}
        />
        {lines.map((line, index) => (
          <fieldset key={line.id} className="line">
            <legend>
              {t.item} {formatCount(index + 1)}
            </legend>
            <SearchableSelect
              label={t.item}
              emptyText={t.noItemsPicker}
              noMatchText={t.noMatch}
              value={line.itemId}
              required
              placeholder={t.search}
              clearLabel={t.clear}
              optionsLabel={t.options}
              options={items
                .filter((item) => item.active)
                .map((item) => ({ value: item.id, label: item.name }))}
              addLabel={t.addItem}
              addText={t.add}
              onAdd={(name) => openAdd("item", line.id, name)}
              onCreate={(name) => openAdd("item", line.id, name)}
              field={`item-${line.id}`}
              error={fieldError(`item-${line.id}`)}
              onBlur={() => validation.touch(`item-${line.id}`)}
              onChange={(value) => updateLine(line.id, { itemId: value })}
            />
            <SearchableSelect
              label={t.unit}
              emptyText={t.noUnitsPicker}
              noMatchText={t.noMatch}
              value={line.unitId}
              required
              placeholder={t.search}
              clearLabel={t.clear}
              optionsLabel={t.options}
              options={units
                .filter((unit) => unit.active)
                .map((unit) => ({
                  value: unit.id,
                  code: unit.symbol,
                  label: unit.name,
                }))}
              addLabel={t.addUnit}
              addText={t.add}
              onAdd={(name) => openAdd("unit", line.id, name)}
              onCreate={(name) => openAdd("unit", line.id, name)}
              field={`unit-${line.id}`}
              error={fieldError(`unit-${line.id}`)}
              onBlur={() => validation.touch(`unit-${line.id}`)}
              onChange={(value) => updateLine(line.id, { unitId: value })}
            />
            <TextField
              label={t.quantity}
              required
              numeric="quantity"
              field={`quantity-${line.id}`}
              error={fieldError(`quantity-${line.id}`)}
              inputMode="decimal"
              value={line.quantity}
              onBlur={() => validation.touch(`quantity-${line.id}`)}
              onChange={(value) => updateLine(line.id, { quantity: value })}
            />
            <TextField
              label={t.unitPrice}
              required
              numeric="money"
              field={`unitPrice-${line.id}`}
              error={fieldError(`unitPrice-${line.id}`)}
              inputMode="decimal"
              value={line.unitPrice}
              trailing={
                line.suggestedPrice && line.unitPrice ? (
                  <span className="suggested-price"><TagIcon size={13} />{t.suggestedPrice}</span>
                ) : line.manualPrice && line.unitPrice ? (
                  <span className="suggested-price"><TagIcon size={13} />{t.typedPrice}</span>
                ) : undefined
              }
              onBlur={() => validation.touch(`unitPrice-${line.id}`)}
              onChange={(value) =>
                updateLine(line.id, {
                  unitPrice: value,
                  manualPrice: value.trim().length > 0,
                  suggestedPrice: false,
                })
              }
            />
            {preview?.lines[index] && (
              <p className="hint line-kg">
                {formatQuantity(line.quantity)} {units.find((unit) => unit.id === line.unitId)?.name ?? ""} × {formatMoney(line.unitPrice || "0")} = {formatMoney(preview.lines[index]?.line_total ?? "0")}
                {preview.lines[index]?.missing_kg
                  ? ` · ${t.missingKgWarning}`
                  : ` · ${formatQuantity(preview.lines[index]?.total_kg)} ${t.kg}`}
                {Number(preview.lines[index]?.commission_amount ?? 0) > 0
                  ? ` · ${t.commission} ${formatMoney(preview.lines[index]?.commission_amount ?? "0")}${commissionDetailLabel(t, preview.lines[index]?.commission_basis, preview.lines[index]?.commission_rate, preview.lines[index]?.commission_source)} · ${t.farmerNet} ${formatMoney(String(Number(preview.lines[index]?.line_total ?? 0) - Number(preview.lines[index]?.commission_amount ?? 0)))}`
                  : ""}
              </p>
            )}
            {lines.length > 1 && (
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  if (line.itemId || line.quantity || line.unitPrice) setConfirmRemoveLine(line.id);
                  else setLines(lines.filter((entry) => entry.id !== line.id));
                }}
              >
                {t.removeLine}
              </button>
            )}
          </fieldset>
        ))}
        <button
          type="button"
          className="ghost"
          onClick={() =>
            setLines([...lines, newLine({ unitId: lines[0]?.unitId ?? "" })])
          }
        >
          <PlusIcon size={13} /> {t.addLine}
        </button>
        <TextField
          label={t.note}
          field="note"
          error={fieldError("note")}
          value={note}
          onBlur={() => validation.touch("note")}
          onChange={setNote}
        />
        {editing?.commission_mode === "full_sale" && (
          <p className="hint">{t.commissionFullSale} · {t.commissionItemRatesIgnored}</p>
        )}
        <div className="adjust-commission-row">
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setAdjustAmount(manualCommission);
              setAdjustReason(manualReason);
              setAdjustError("");
              setAdjustOpen(true);
            }}
          >
            {t.adjustCommission}
          </button>
          {manualCommission.trim() && (
            <span className="hint">{t.commission}: {formatMoney(manualCommission)} · {manualReason}</span>
          )}
        </div>
        {previewError && <p className="notice error" role="alert">{previewError}</p>}
        {preview && (
          <dl className="sale-preview" aria-label={t.newSale}>
            <div><dt>{t.grossTotal}</dt><dd>{formatMoney(preview.gross_total)}</dd></div>
            <div><dt>{t.commission} ({preview.commission_mode === "full_sale" ? t.commissionFullSale : t.commissionPerProduct}){preview.commission_mode === "full_sale" ? commissionDetailLabel(t, preview.commission_basis, preview.commission_rate, preview.commission_source) : ""}</dt><dd>{formatMoney(preview.commission_total)}</dd></div>
            <div><dt>{t.farmerNet}</dt><dd>{formatMoney(preview.farmer_net_total)}</dd></div>
            <div><dt>{t.khajna}{preview.khajna_recipient_name ? ` (${preview.khajna_recipient_name})` : ""}</dt><dd>{formatMoney(preview.khajna_total)}</dd></div>
            <div><dt>{t.wholesalerTotal}</dt><dd>{formatMoney(preview.wholesaler_total)}</dd></div>
            <div><dt>{t.totalKg}</dt><dd>{formatQuantity(preview.total_kg)} {t.kg}</dd></div>
          </dl>
        )}
        {preview && preview.missing_kg_count > 0 && (
          <p className="hint">{t.missingKgWarning}</p>
        )}
        <div className="sale-footer">
          <div className="total-row">
            <span>{t.total}</span>
            <strong>{formatMoney(total)}</strong>
          </div>
          {editing && !confirmDiscard && (
            <button type="button" className="ghost" onClick={cancelEdit}>
              {t.cancelEdit}
            </button>
          )}
          {editing && confirmDiscard ? (
            <span className="discard-confirm" role="alert">
              <span>{t.discardChanges}</span>
              <button type="button" className="ghost" onClick={() => setConfirmDiscard(false)}>
                {t.keepEditing}
              </button>
              <button
                type="button"
                className="danger-solid"
                onClick={() => { setConfirmDiscard(false); onCancelEdit(); }}
              >
                {t.discard}
              </button>
            </span>
          ) : (
            <button className="primary" disabled={saving} type="submit">
              {editing ? t.saveChanges : t.saveSale}
            </button>
          )}
        </div>
      </form>
      {quickEnroll && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={closeQuickEnroll}
        >
          <div
            ref={quickEnrollPanelRef}
            tabIndex={-1}
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label={quickEnroll === "farmer" ? t.enrollFarmer : t.enrollWholesaler}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="panel-head">
              <h2 className="with-icon">
                {quickEnroll === "farmer" ? <LeafIcon /> : <StoreIcon />}
                {quickEnroll === "farmer" ? t.enrollFarmer : t.enrollWholesaler}
              </h2>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                onClick={closeQuickEnroll}
              >
                <XIcon />
              </button>
            </div>
            <Enrollment
              t={t}
              locale={locale}
              dateFormat={dateFormat}
              kind={quickEnroll}
              date={date}
              notify={notify}
              autoFocus
              initialName={quickEnrollName}
              onEnrolled={async (party) => {
                if (party.kind === "farmer") setFarmerId(party.id);
                else changeWholesaler(party.id);
                setQuickEnroll(null);
                await onSaved();
                focusField(
                  party.kind === "farmer"
                    ? "wholesaler"
                    : `item-${lines[0]?.id ?? ""}`,
                );
              }}
            />
          </div>
        </div>
      )}
      {addKind && (
        <div className="modal-backdrop" role="presentation" onClick={closeAdd}>
          <div
            ref={addPanelRef}
            tabIndex={-1}
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label={addKind === "item" ? t.addItem : t.addUnit}
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => { if (event.key === "Escape") closeAdd(); }}
          >
            <div className="panel-head">
              <h2>{addKind === "item" ? t.addItem : t.addUnit}</h2>
              <button type="button" className="ghost icon-action" aria-label={t.cancel} onClick={closeAdd}>
                <XIcon />
              </button>
            </div>
            <form
              noValidate
              ref={addValidation.formRef}
              onSubmit={(event) => {
                event.preventDefault();
                if (!addValidation.attempt(addErrors)) return;
                void (async () => {
                  try {
                    if (addKind === "item") {
                      const item = await api.createItem(addName.trim());
                      if (addLineId !== null) updateLine(addLineId, { itemId: item.id });
                    } else {
                      const unit = await api.createUnit(addName.trim(), addSymbol.trim());
                      if (addLineId !== null) updateLine(addLineId, { unitId: unit.id });
                    }
                    const lineId = addLineId;
                    setAddKind(null);
                    setAddName("");
                    setAddSymbol("");
                    await onSaved();
                    if (lineId !== null) focusField(`quantity-${lineId}`);
                  } catch (error) {
                    notify(errorText(error, t), true);
                  }
                })();
              }}
            >
              <TextField
                label={t.name}
                required
                autoFocus={addKind === "item" || !addName}
                field="name"
                error={addValidation.visible(addErrors, t, "name")}
                value={addName}
                onBlur={() => addValidation.touch("name")}
                onChange={setAddName}
              />
              {addKind === "unit" && (
                <TextField
                  label={t.unitSymbol}
                  required
                  autoFocus={Boolean(addName)}
                  field="symbol"
                  error={addValidation.visible(addErrors, t, "symbol")}
                  value={addSymbol}
                  onBlur={() => addValidation.touch("symbol")}
                  onChange={setAddSymbol}
                />
              )}
              <div className="action-row dialog-actions">
                <button type="button" className="ghost" onClick={closeAdd}>{t.cancel}</button>
                <button type="submit" className="primary">{addKind === "item" ? t.addItem : t.addUnit}</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {confirmRemoveLine !== null && (() => {
        const index = lines.findIndex((entry) => entry.id === confirmRemoveLine);
        const line = lines[index];
        if (!line) return null;
        const itemName = items.find((item) => item.id === line.itemId)?.name ?? t.item;
        const unitName = units.find((unit) => unit.id === line.unitId)?.name ?? "";
        return (
          <ConfirmDialog
            t={t}
            title={t.removeLineTitle}
            body={fill(t.removeLineBody, {
              line: `${itemName} ${formatQuantity(line.quantity)} ${unitName}`.trim(),
            })}
            confirmLabel={t.removeLineTitle}
            onCancel={() => setConfirmRemoveLine(null)}
            onConfirm={() => {
              setConfirmRemoveLine(null);
              setLines(lines.filter((entry) => entry.id !== line.id));
              notify(t.lineRemoved, false, {
                label: t.undo,
                run: () =>
                  setLines((current) => {
                    const next = [...current];
                    next.splice(Math.min(index, next.length), 0, line);
                    return next;
                  }),
              });
            }}
          />
        );
      })()}
      {adjustOpen && (
        <InputDialog
          t={t}
          title={t.adjustCommission}
          subtitle={t.adjustCommissionHelp}
          primaryLabel={t.saveAdjustment}
          onCancel={() => setAdjustOpen(false)}
          onSubmit={(event) => {
            event.preventDefault();
            if (!adjustAmount.trim()) {
              setManualCommission("");
              setManualReason("");
              setAdjustOpen(false);
              return;
            }
            if (!adjustReason.trim()) {
              setAdjustError(t.valManualReasonRequired);
              return;
            }
            setManualCommission(adjustAmount.trim());
            setManualReason(adjustReason.trim());
            setAdjustOpen(false);
          }}
        >
          <TextField
            label={t.manualCommission}
            field="adjustAmount"
            numeric="money"
            autoFocus
            value={adjustAmount}
            onChange={setAdjustAmount}
          />
          <TextField
            label={t.manualCommissionReason}
            field="adjustReason"
            required
            value={adjustReason}
            error={adjustError || undefined}
            onChange={(value) => { setAdjustReason(value); setAdjustError(""); }}
          />
          {manualCommission.trim() && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setManualCommission("");
                setManualReason("");
                setAdjustOpen(false);
              }}
            >
              {t.clearAdjustment}
            </button>
          )}
        </InputDialog>
      )}
      {editReasonOpen && editing && (
        <ReasonDialog
          t={t}
          title={`${t.edit}: ${editing.id.slice(0, 8)}`}
          reasonLabel={t.editReason}
          busy={saving}
          onCancel={() => setEditReasonOpen(false)}
          onConfirm={({ reason }) => void save(reason)}
        />
      )}
    </>
  );
}
