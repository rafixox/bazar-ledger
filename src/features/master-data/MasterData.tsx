import { useState } from "react";
import { api, type Item, type Party, type PartyKind, type PriceRule, type Unit } from "../../shared/api/client";
import { formatMoney, type MessageKey } from "../../shared/i18n/messages";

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
  const [unitName, setUnitName] = useState("");
  const [unitSymbol, setUnitSymbol] = useState("");
  const [priceItem, setPriceItem] = useState("");
  const [priceUnit, setPriceUnit] = useState("");
  const [priceWholesaler, setPriceWholesaler] = useState("");
  const [price, setPrice] = useState("");
  const [search, setSearch] = useState("");

  async function run(action: () => Promise<unknown>, message: string) {
    try {
      await action();
      notify(message);
      await onChanged();
    } catch (error) {
      notify(String(error), true);
    }
  }

  const parties = [...farmers, ...wholesalers].filter((party) =>
    party.name.toLowerCase().includes(search.toLowerCase()),
  );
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
            setPartyName(""); setPhone(""); setAddress("");
          }}
        >
          <label>{t.farmer} / {t.wholesaler}
            <select value={partyKind} onChange={(event) => setPartyKind(event.target.value as PartyKind)}>
              <option value="farmer">{t.farmer}</option>
              <option value="wholesaler">{t.wholesaler}</option>
            </select>
          </label>
          <label>{t.name}<input required value={partyName} onChange={(event) => setPartyName(event.target.value)} /></label>
          <label>{t.phone}<input value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
          <label>{t.address}<input value={address} onChange={(event) => setAddress(event.target.value)} /></label>
          <button className="primary" type="submit">{t.save}</button>
        </form>
        <input aria-label={t.search} placeholder={t.search} value={search} onChange={(event) => setSearch(event.target.value)} />
        <ul className="rows">
          {parties.map((party) => (
            <li key={party.id}>
              <span>
                <strong>{party.name}</strong> <small>{party.kind === "farmer" ? t.farmer : t.wholesaler} · {party.active ? t.active : t.inactive}</small>
                <br /><small>{t.balance}: {formatMoney(party.balance)}{party.phone ? ` · ${party.phone}` : ""}</small>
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
        <form onSubmit={(event) => { event.preventDefault(); void run(() => api.createItem(itemName), itemName); setItemName(""); }}>
          <label>{t.item}<input required value={itemName} onChange={(event) => setItemName(event.target.value)} /></label>
          <button className="primary" type="submit">{t.addItem}</button>
        </form>
        <ul className="rows">{items.map((item) => <li key={item.id}><span>{item.name}</span><small>{item.active ? t.active : t.inactive}</small></li>)}</ul>
        <form onSubmit={(event) => { event.preventDefault(); void run(() => api.createUnit(unitName, unitSymbol), unitName); setUnitName(""); setUnitSymbol(""); }}>
          <label>{t.unit}<input required value={unitName} onChange={(event) => setUnitName(event.target.value)} /></label>
          <label>{t.unit} symbol<input value={unitSymbol} onChange={(event) => setUnitSymbol(event.target.value)} /></label>
          <button className="primary" type="submit">{t.addUnit}</button>
        </form>
        <ul className="rows">{units.map((unit) => <li key={unit.id}><span>{unit.name}</span><small>{unit.symbol}</small></li>)}</ul>
      </section>

      <section className="panel">
        <h2>{t.priceRules}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void run(() => api.setPriceRule(priceItem, priceUnit, priceWholesaler || null, price), t.setPrice);
          }}
        >
          <label>{t.item}
            <select required value={priceItem} onChange={(event) => setPriceItem(event.target.value)}>
              <option value="">{t.select}</option>
              {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>{t.unit}
            <select required value={priceUnit} onChange={(event) => setPriceUnit(event.target.value)}>
              <option value="">{t.select}</option>
              {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
            </select>
          </label>
          <label>{t.wholesaler}
            <select value={priceWholesaler} onChange={(event) => setPriceWholesaler(event.target.value)}>
              <option value="">{t.generalPrice}</option>
              {wholesalers.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
            </select>
          </label>
          <label>{t.unitPrice}<input required inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
          <button className="primary" type="submit">{t.setPrice}</button>
        </form>
        <ul className="rows">
          {priceRules.map((rule) => (
            <li key={rule.id}>
              <span>{itemNameById.get(rule.item_id) ?? rule.item_id} / {unitNameById.get(rule.unit_id) ?? rule.unit_id}
                <br /><small>{rule.wholesaler_id ? wholesalerNameById.get(rule.wholesaler_id) ?? rule.wholesaler_id : t.generalPrice}</small>
              </span>
              <strong>{formatMoney(rule.price)}</strong>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
