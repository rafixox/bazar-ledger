import { useEffect, useRef, useState } from "react";
import {
  api,
  isDesktop,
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
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { BoxIcon, LeafIcon, PencilIcon, PowerIcon, StoreIcon, TagIcon, TrashIcon, UsersIcon } from "../../shared/ui/icons";
import { Enrollment } from "./Enrollment";
import { EmptyState, SectionHeader } from "../../shared/ui/Section";

interface Props {
  t: Record<MessageKey, string>;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  priceRules: PriceRule[];
  refreshKey: number;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  partyKind: PartyKind;
  onPartyKindChange: (kind: PartyKind) => void;
  onOpenProfile: (partyId: string) => void;
}

export function MasterData({ t, date, farmers, wholesalers, items, units, priceRules, refreshKey, onChanged, notify, partyKind, onPartyKindChange: setPartyKind, onOpenProfile }: Props) {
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
  const [debounced, setDebounced] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [partyPage, setPartyPage] = useState(0);
  const [partyPageSize, setPartyPageSize] = useState(10);
  const [parties, setParties] = useState<Party[]>([]);
  const [partyTotal, setPartyTotal] = useState(0);
  const [itemPage, setItemPage] = useState(0);
  const [unitPage, setUnitPage] = useState(0);
  const [rulePage, setRulePage] = useState(0);
  const [listPageSize, setListPageSize] = useState(10);
  const seq = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isDesktop()) return;
    const current = ++seq.current;
    api
      .listPartiesPage(null, debounced, showInactive, partyPageSize, partyPage * partyPageSize)
      .then((result) => {
        if (seq.current !== current) return;
        if (result.items.length === 0 && result.total > 0 && partyPage > 0) {
          setPartyPage(clampPage(partyPage - 1, result.total, partyPageSize));
          return;
        }
        setParties(result.items);
        setPartyTotal(result.total);
      })
      .catch((error: unknown) => {
        if (seq.current === current) notify(errorText(error, t), true);
      });
  }, [debounced, showInactive, partyPage, partyPageSize, refreshKey, notify, t]);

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

  const allItems = items.filter((item) => showInactive || item.active);
  const allUnits = units.filter((unit) => showInactive || unit.active);
  const visibleItems = allItems.slice(itemPage * listPageSize, (itemPage + 1) * listPageSize);
  const visibleUnits = allUnits.slice(unitPage * listPageSize, (unitPage + 1) * listPageSize);
  const visibleRules = priceRules.slice(rulePage * listPageSize, (rulePage + 1) * listPageSize);
  const itemNameById = new Map(items.map((item) => [item.id, item.name]));
  const unitNameById = new Map(units.map((unit) => [unit.id, unit.name]));
  const wholesalerNameById = new Map(wholesalers.map((party) => [party.id, party.name]));

  return (
    <div className="grid">
      <section className="panel" aria-label={t.people}>
        <SectionHeader icon={<UsersIcon size={18} />} title={t.people} description={t.peopleHelp} />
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
        <SearchInput label={t.search} placeholder={t.search} clearLabel={t.clear} value={search} onChange={(value) => { setSearch(value); setPartyPage(0); }} />
        <Checkbox label={t.showInactive} checked={showInactive} onChange={(value) => { setShowInactive(value); setPartyPage(0); setItemPage(0); setUnitPage(0); }} />
        <ul className="rows compact-rows">
          {parties.map((party) => (
            <li key={party.id}>
              <span>
                <button type="button" className="party-link" title={t.viewProfile} onClick={() => onOpenProfile(party.id)}><span className="party-name">{party.name}</span>{party.code && <small className="party-code">{party.code}</small>}</button>{" "}
                <small>{party.kind === "farmer" ? t.farmer : t.wholesaler} · {party.merged_into_id ? t.merged : party.active ? t.active : t.inactive}</small>
                {" "}<small>{t.balance}: {formatMoney(party.balance)}{party.phone ? ` · ${party.phone}` : ""}</small>
              </span>
              {!party.merged_into_id && (
                <button
                  type="button"
                  className={party.active ? "ghost danger icon-only" : "ghost icon-only"}
                  aria-label={party.active ? t.deactivate : t.activate}
                  title={party.active ? t.deactivate : t.activate}
                  disabled={busy}
                  onClick={() => void run(() => api.updateParty(party, !party.active), party.name)}
                >
                  <PowerIcon size={14} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {parties.length === 0 && <EmptyState icon={<UsersIcon size={18} />} text={search ? t.noMatchingSales : t.noPartiesYet} actionLabel={search ? t.clearSearch : undefined} onAction={search ? () => { setSearch(""); setPartyPage(0); } : undefined} />}
        <Pagination t={t} total={partyTotal} page={partyPage} pageSize={partyPageSize} onPage={setPartyPage} onPageSize={(size) => { setPartyPageSize(size); setPartyPage(0); }} />
        <h3>{t.mergeParties}</h3><p className="hint">{t.mergeHelp}</p>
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

      <section className="panel" aria-label={t.itemsUnits}>
        <SectionHeader icon={<BoxIcon size={18} />} title={t.itemsUnits} description={t.itemsUnitsHelp} />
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
        <ul className="rows compact-rows">
          {visibleItems.map((item) => (
            <li key={item.id}>
              <span>{item.name} <small>{item.active ? t.active : t.inactive}</small></span>
              <button
                type="button"
                className="ghost icon-only"
                aria-label={t.edit}
                title={t.edit}
                onClick={() => {
                  setEditingItem(item);
                  setItemName(item.name);
                  setItemActive(item.active);
                }}
              >
                <PencilIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
        {visibleItems.length === 0 && <EmptyState icon={<BoxIcon size={18} />} text={t.noItemsMasterYet} />}
        <Pagination t={t} total={allItems.length} page={itemPage} pageSize={listPageSize} onPage={setItemPage} onPageSize={(size) => { setListPageSize(size); setItemPage(0); setUnitPage(0); setRulePage(0); }} />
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
        <ul className="rows compact-rows">
          {visibleUnits.map((unit) => (
            <li key={unit.id}>
              <span>{unit.name} <small>{unit.symbol} · {unit.active ? t.active : t.inactive}</small></span>
              <button
                type="button"
                className="ghost icon-only"
                aria-label={t.edit}
                title={t.edit}
                onClick={() => {
                  setEditingUnit(unit);
                  setUnitName(unit.name);
                  setUnitSymbol(unit.symbol);
                  setUnitActive(unit.active);
                }}
              >
                <PencilIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
        {visibleUnits.length === 0 && <EmptyState icon={<BoxIcon size={18} />} text={t.noUnitsYet} />}
        <Pagination t={t} total={allUnits.length} page={unitPage} pageSize={listPageSize} onPage={setUnitPage} onPageSize={(size) => { setListPageSize(size); setItemPage(0); setUnitPage(0); setRulePage(0); }} />
      </section>

      <section className="panel" aria-label={t.priceRules}>
        <SectionHeader icon={<TagIcon size={18} />} title={t.priceRules} description={t.priceRulesHelp} />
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
        <ul className="rows compact-rows">
          {visibleRules.map((rule) => (
            <li key={rule.id}>
              <span>
                {itemNameById.get(rule.item_id) ?? rule.item_id} / {unitNameById.get(rule.unit_id) ?? rule.unit_id}
                {" "}<small>{rule.wholesaler_id ? wholesalerNameById.get(rule.wholesaler_id) ?? rule.wholesaler_id : t.generalPrice}</small>
              </span>
              <span>
                <strong>{formatMoney(rule.price)}</strong>{" "}
                <button
                  type="button"
                  className="ghost danger icon-only"
                  aria-label={t.delete}
                  title={t.delete}
                  disabled={busy}
                  onClick={() => void run(() => api.deletePriceRule(rule.id), t.delete)}
                >
                  <TrashIcon size={14} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        {visibleRules.length === 0 && <EmptyState icon={<TagIcon size={18} />} text={t.noPriceRulesMasterYet} />}
        <Pagination t={t} total={priceRules.length} page={rulePage} pageSize={listPageSize} onPage={setRulePage} onPageSize={(size) => { setListPageSize(size); setItemPage(0); setUnitPage(0); setRulePage(0); }} />
      </section>
    </div>
  );
}
