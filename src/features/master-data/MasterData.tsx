import { useState } from "react";
import {
  api,
  type Item,
  type Party,
  type PartyKind,
  type PriceRule,
  type Unit,
} from "../../shared/api/client";
import { formatMoney, type MessageKey } from "../../shared/i18n/messages";
import { Checkbox } from "../../shared/ui/Checkbox";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { SearchInput } from "../../shared/ui/SearchInput";

interface Props {
  t: Record<MessageKey, string>;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  priceRules: PriceRule[];
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
}

export function MasterData({ t, farmers, wholesalers, items, units, priceRules, onChanged, notify }: Props) {
  const [partyKind, setPartyKind] = useState<PartyKind>("farmer");
  const [partyName, setPartyName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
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

  async function run(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      notify(message);
      await onChanged();
    } catch (error) {
      notify(String(error), true);
    }
  }

  const parties = [...farmers, ...wholesalers].filter(
    (party) =>
      (showInactive || party.active) &&
      party.name.toLowerCase().includes(search.toLowerCase()),
  );
  const visibleItems = items.filter((item) => showInactive || item.active);
  const visibleUnits = units.filter((unit) => showInactive || unit.active);
  const itemNameById = new Map(items.map((item) => [item.id, item.name]));
  const unitNameById = new Map(units.map((unit) => [unit.id, unit.name]));
  const wholesalerNameById = new Map(wholesalers.map((party) => [party.id, party.name]));

  return (
    <div className="grid">
      <section className="panel">
        <h2>{partyKind === "farmer" ? t.addFarmer : t.addWholesaler}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => api.createParty(partyKind, partyName, phone, address), partyName);
            setPartyName("");
            setPhone("");
            setAddress("");
          }}
        >
          <SearchableSelect
            label={`${t.farmer} / ${t.wholesaler}`}
            value={partyKind}
            searchable={false}
            options={[
              { value: "farmer", label: t.farmer },
              { value: "wholesaler", label: t.wholesaler },
            ]}
            onChange={(value) => setPartyKind(value as PartyKind)}
          />
          <label>{t.name}<input required value={partyName} onChange={(event) => setPartyName(event.target.value)} /></label>
          <label>{t.phone}<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>{t.address}<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
          <button className="primary" type="submit">{t.save}</button>
        </form>
        <SearchInput label={t.search} placeholder={t.search} value={search} onChange={setSearch} />
        <Checkbox label={t.showInactive} checked={showInactive} onChange={setShowInactive} />
        <ul className="rows">
          {parties.map((party) => (
            <li key={party.id}>
              <span>
                <strong>{party.name}</strong>{" "}
                <small>{party.kind === "farmer" ? t.farmer : t.wholesaler} · {party.active ? t.active : t.inactive}</small>
                <br />
                <small>{t.balance}: {formatMoney(party.balance)}{party.phone ? ` · ${party.phone}` : ""}</small>
              </span>
              <button className="ghost" onClick={() => void run(() => api.updateParty(party, !party.active), party.name)}>
                {party.active ? t.deactivate : t.activate}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>{t.addItem} / {t.addUnit}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (editingItem) {
              void run(() => api.updateItem(editingItem.id, itemName, itemActive), itemName);
              setEditingItem(null);
            } else {
              void run(() => api.createItem(itemName), itemName);
            }
            setItemName("");
            setItemActive(true);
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
            if (editingUnit) {
              void run(() => api.updateUnit(editingUnit.id, unitName, unitSymbol, unitActive), unitName);
              setEditingUnit(null);
            } else {
              void run(() => api.createUnit(unitName, unitSymbol), unitName);
            }
            setUnitName("");
            setUnitSymbol("");
            setUnitActive(true);
          }}
        >
          <label>{t.unit}<input required value={unitName} onChange={(event) => setUnitName(event.target.value)} /></label>
          <label>{t.unit} symbol<input value={unitSymbol} onChange={(event) => setUnitSymbol(event.target.value)} /></label>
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
            options={wholesalers.filter((party) => party.active).map((party) => ({
              value: party.id,
              label: party.name,
              subtitle: formatMoney(party.balance),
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
              <strong>{formatMoney(rule.price)}</strong>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
