import { useState } from "react";
import {
  api,
  type Item,
  type Party,
  type PartyKind,
  type PriceRule,
  type Unit,
} from "../../shared/api/client";
import { errorText, formatMoney, type MessageKey } from "../../shared/i18n/messages";
import { useBusy } from "../../shared/ui/useBusy";
import { Checkbox } from "../../shared/ui/Checkbox";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { SearchInput } from "../../shared/ui/SearchInput";
import { LeafIcon, StoreIcon } from "../../shared/ui/icons";
import { Enrollment } from "./Enrollment";

interface Props {
  t: Record<MessageKey, string>;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  priceRules: PriceRule[];
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  partyKind: PartyKind;
  onPartyKindChange: (kind: PartyKind) => void;
  onOpenProfile: (partyId: string) => void;
}

export function MasterData({ t, date, farmers, wholesalers, items, units, priceRules, onChanged, notify, partyKind, onPartyKindChange: setPartyKind, onOpenProfile }: Props) {
  const [mergePrimary, setMergePrimary] = useState("");
  const [mergeDuplicate, setMergeDuplicate] = useState("");
  const [mergeConfirmed, setMergeConfirmed] = useState(false);
  const [itemName, setItemName] = useState("");
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [itemActive, setItemActive] = useState(true);
  const [unitName, setUnitName] = useState("");
  const [unitSymbol, setUnitSymbol] = useState("");
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [unitActive, setUnitActive] = useState(true);
  const [priceItem, setPriceItem] = useState("");
  const [priceUnit, setPriceUnit] = useState("");
  const [priceWholesaler, setPriceWholesaler] = useState("");
  const [price, setPrice] = useState("");
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const { busy, run: runBusy } = useBusy();
  async function run(action: () => Promise<unknown>, message: string) {
    await runBusy(async () => {
      try {
        await action();
        notify(message);
        await onChanged();
      } catch (error) {
        notify(errorText(error, t), true);
      }
    });
  }

  const parties = [...farmers, ...wholesalers].filter(
    (party) =>
      (showInactive || party.active) &&
      `${party.name} ${party.code} ${party.phone ?? ""}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const visibleItems = items.filter((item) => showInactive || item.active);
  const visibleUnits = units.filter((unit) => showInactive || unit.active);
  const itemNameById = new Map(items.map((item) => [item.id, item.name]));
  const unitNameById = new Map(units.map((unit) => [unit.id, unit.name]));
  const wholesalerNameById = new Map(wholesalers.map((party) => [party.id, party.name]));

  return (
    <div className="grid">
      <section className="panel">
        <div className="enroll-tabs" role="tablist" aria-label={`${t.enrollFarmer} / ${t.enrollWholesaler}`}>
          <button
            type="button"
            role="tab"
            aria-selected={partyKind === "farmer"}
            className={partyKind === "farmer" ? "nav active" : "nav"}
            onClick={() => setPartyKind("farmer")}
          >
            <LeafIcon /> {t.enrollFarmer}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={partyKind === "wholesaler"}
            className={partyKind === "wholesaler" ? "nav active" : "nav"}
            onClick={() => setPartyKind("wholesaler")}
          >
            <StoreIcon /> {t.enrollWholesaler}
          </button>
        </div>
        <Enrollment
          key={partyKind}
          t={t}
          kind={partyKind}
          date={date}
          notify={notify}
          onEnrolled={async () => {
            await onChanged();
          }}
        />
        <SearchInput label={t.search} placeholder={t.search} clearLabel={t.clear} value={search} onChange={setSearch} />
        <Checkbox label={t.showInactive} checked={showInactive} onChange={setShowInactive} />
        <ul className="rows">
          {parties.map((party) => (
            <li key={party.id}>
              <span>
                <button type="button" className="ghost party-link" title={t.viewProfile} onClick={() => onOpenProfile(party.id)}>{party.code} {party.name}</button>{" "}
                <small>{party.kind === "farmer" ? t.farmer : t.wholesaler} · {party.merged_into_id ? t.merged : party.active ? t.active : t.inactive}</small>
                <br />
                <small>{t.balance}: {formatMoney(party.balance)}{party.phone ? ` · ${party.phone}` : ""}</small>
              </span>
              {!party.merged_into_id && (
                <button className="ghost" disabled={busy} onClick={() => void run(() => api.updateParty(party, !party.active), party.name)}>
                  {party.active ? t.deactivate : t.activate}
                </button>
              )}
            </li>
          ))}
        </ul>
        <h3>{t.mergeParties}</h3>
        <SearchableSelect
          label={t.mergeInto}
          value={mergePrimary}
          clearable
          placeholder={t.search}
          clearLabel={t.clear}
          optionsLabel={t.options}
          options={(partyKind === "farmer" ? farmers : wholesalers).filter((party) => party.active && !party.merged_into_id).map((party) => ({
            value: party.id,
            label: `${party.code} ${party.name}`,
            subtitle: `${party.code} · ${formatMoney(party.balance)}`,
          }))}
          onChange={setMergePrimary}
        />
        <SearchableSelect
          label={t.mergeDuplicate}
          value={mergeDuplicate}
          clearable
          placeholder={t.search}
          clearLabel={t.clear}
          optionsLabel={t.options}
          options={(partyKind === "farmer" ? farmers : wholesalers)
            .filter((party) => party.id !== mergePrimary && !party.merged_into_id)
            .map((party) => ({
              value: party.id,
              label: `${party.code} ${party.name}`,
              subtitle: `${party.code} · ${formatMoney(party.balance)}`,
            }))}
          onChange={setMergeDuplicate}
        />
        {mergePrimary && mergeDuplicate && (
          <p className="hint">
            {t.balance}:{" "}
            {formatMoney(
              (
                Number(
                  (partyKind === "farmer" ? farmers : wholesalers).find(
                    (party) => party.id === mergePrimary,
                  )?.balance ?? 0,
                ) +
                Number(
                  (partyKind === "farmer" ? farmers : wholesalers).find(
                    (party) => party.id === mergeDuplicate,
                  )?.balance ?? 0,
                )
              ).toFixed(2),
            )}
          </p>
        )}
        <Checkbox label={t.mergeConfirm} checked={mergeConfirmed} onChange={setMergeConfirmed} />
        <button
          type="button"
          className="ghost"
          disabled={busy || !mergePrimary || !mergeDuplicate || !mergeConfirmed}
          onClick={() =>
            void run(async () => {
              const merged = await api.mergeParties(
                mergePrimary,
                mergeDuplicate,
                "duplicate enrollment",
              );
              setMergeDuplicate("");
              setMergeConfirmed(false);
              return merged;
            }, t.merge)
          }
        >
          {t.merge}
        </button>
      </section>

      <section className="panel">
        <h2>{t.addItem} / {t.addUnit}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const name = itemName;
            const active = itemActive;
            const editing = editingItem;
            void run(async () => {
              if (editing) await api.updateItem(editing.id, name, active);
              else await api.createItem(name);
              setEditingItem(null);
              setItemName("");
              setItemActive(true);
            }, name);
          }}
        >
          <label>{t.item}<input required value={itemName} onChange={(event) => setItemName(event.target.value)} /></label>
          {editingItem && <Checkbox label={t.active} checked={itemActive} onChange={setItemActive} />}
          <button className="primary" type="submit">{editingItem ? t.edit : t.addItem}</button>
          {editingItem && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setEditingItem(null);
                setItemName("");
                setItemActive(true);
              }}
            >
              {t.cancel}
            </button>
          )}
        </form>
        <ul className="rows">
          {visibleItems.map((item) => (
            <li key={item.id}>
              <span>{item.name} <small>{item.active ? t.active : t.inactive}</small></span>
              <button
                className="ghost"
                onClick={() => {
                  setEditingItem(item);
                  setItemName(item.name);
                  setItemActive(item.active);
                }}
              >
                {t.edit}
              </button>
            </li>
          ))}
        </ul>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const name = unitName;
            const symbol = unitSymbol;
            const active = unitActive;
            const editing = editingUnit;
            void run(async () => {
              if (editing) await api.updateUnit(editing.id, name, symbol, active);
              else await api.createUnit(name, symbol);
              setEditingUnit(null);
              setUnitName("");
              setUnitSymbol("");
              setUnitActive(true);
            }, name);
          }}
        >
          <label>{t.unit}<input required value={unitName} onChange={(event) => setUnitName(event.target.value)} /></label>
          <label>{t.unitSymbol}<input value={unitSymbol} onChange={(event) => setUnitSymbol(event.target.value)} /></label>
          {editingUnit && <Checkbox label={t.active} checked={unitActive} onChange={setUnitActive} />}
          <button className="primary" type="submit">{editingUnit ? t.edit : t.addUnit}</button>
          {editingUnit && (
            <button
              type="button"
              className="ghost"
              onClick={() => {
                setEditingUnit(null);
                setUnitName("");
                setUnitSymbol("");
                setUnitActive(true);
              }}
            >
              {t.cancel}
            </button>
          )}
        </form>
        <ul className="rows">
          {visibleUnits.map((unit) => (
            <li key={unit.id}>
              <span>{unit.name} <small>{unit.symbol} · {unit.active ? t.active : t.inactive}</small></span>
              <button
                className="ghost"
                onClick={() => {
                  setEditingUnit(unit);
                  setUnitName(unit.name);
                  setUnitSymbol(unit.symbol);
                  setUnitActive(unit.active);
                }}
              >
                {t.edit}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t.priceRules}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!priceItem || !priceUnit) {
              notify(t.select, true);
              return;
            }
            void run(() => api.setPriceRule(priceItem, priceUnit, priceWholesaler || null, price), t.setPrice);
          }}
        >
          <SearchableSelect
            label={t.item}
            value={priceItem}
            required
            placeholder={t.search}
            options={items.filter((item) => item.active).map((item) => ({ value: item.id, label: item.name }))}
            onChange={setPriceItem}
          />
          <SearchableSelect
            label={t.unit}
            value={priceUnit}
            required
            placeholder={t.search}
            options={units.filter((unit) => unit.active).map((unit) => ({
              value: unit.id,
              label: unit.name,
              subtitle: unit.symbol,
            }))}
            onChange={setPriceUnit}
          />
          <SearchableSelect
            label={t.wholesaler}
            value={priceWholesaler}
            clearable
            placeholder={t.generalPrice}
            clearLabel={t.clear}
            optionsLabel={t.options}
            options={wholesalers.filter((party) => party.active).map((party) => ({
              value: party.id,
              label: party.name,
              subtitle: `${party.code} · ${formatMoney(party.balance)}`,
            }))}
            onChange={setPriceWholesaler}
          />
          <label>{t.unitPrice}<input required inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
          <button className="primary" type="submit">{t.setPrice}</button>
        </form>
        <ul className="rows">
          {priceRules.map((rule) => (
            <li key={rule.id}>
              <span>
                {itemNameById.get(rule.item_id) ?? rule.item_id} / {unitNameById.get(rule.unit_id) ?? rule.unit_id}
                <br />
                <small>{rule.wholesaler_id ? wholesalerNameById.get(rule.wholesaler_id) ?? rule.wholesaler_id : t.generalPrice}</small>
              </span>
              <span>
                <strong>{formatMoney(rule.price)}</strong>{" "}
                <button
                  type="button"
                  className="ghost danger compact-action"
                  disabled={busy}
                  onClick={() => void run(() => api.deletePriceRule(rule.id), t.delete)}
                >
                  {t.delete}
                </button>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
