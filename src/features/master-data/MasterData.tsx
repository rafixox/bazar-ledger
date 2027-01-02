import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  api,
  isDesktop,
  type ChargeBasis,
  type Item,
  type ItemUnitKg,
  type Party,
  type PartyKind,
  type PriceRule,
  type Unit,
} from "../../shared/api/client";
import { errorText, formatMoney, formatQuantity, localizeDigits, type Locale, type MessageKey } from "../../shared/i18n/messages";
import type { DateFormatPreference } from "../../shared/date/dateFormat";
import { partyBalanceLabel, partyOption } from "../../shared/party/partyBalance";
import { PartyIdentity } from "../../shared/party/PartyAvatar";
import { useBusy } from "../../shared/ui/useBusy";
import { useModalFocus } from "../../shared/ui/useModalFocus";
import { Checkbox } from "../../shared/ui/Checkbox";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { SearchInput } from "../../shared/ui/SearchInput";
import { Pagination, clampPage } from "../../shared/ui/Pagination";
import { ConfirmDialog, fill } from "../../shared/ui/ConfirmDialog";
import { Tabs } from "../../shared/ui/Tabs";
import {
  AlertIcon,
  BookIcon,
  BoxIcon,
  ChartIcon,
  LeafIcon,
  PencilIcon,
  PlusIcon,
  PowerIcon,
  StoreIcon,
  TagIcon,
  TrashIcon,
  UsersIcon,
  XIcon,
} from "../../shared/ui/icons";
import { Enrollment } from "./Enrollment";
import { PriceHistoryPanel } from "../reports/PriceHistoryPanel";
import { EmptyState, SectionHeader } from "../../shared/ui/Section";
import { TextField } from "../../shared/validation/Field";
import { useValidation } from "../../shared/validation/useValidation";
import {
  positiveDecimal,
  requiredSelect,
  requiredText,
  type FieldErrors,
} from "../../shared/validation/validation";
import { ActionButton } from "../../shared/ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  priceRules: PriceRule[];
  refreshKey: number;
  onChanged: () => Promise<void>;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
  partyKind: PartyKind;
  onPartyKindChange: (kind: PartyKind) => void;
  onOpenProfile: (partyId: string) => void;
}

type Tab = "farmer" | "wholesaler" | "item" | "unit" | "kg" | "rule";
type Dialog = "enroll" | "item" | "unit" | "kg" | "rule" | "merge" | null;

export function MasterData({ t, locale = "en", dateFormat, date, farmers, wholesalers, items, units, priceRules, refreshKey, onChanged, notify, partyKind, onPartyKindChange: setPartyKind, onOpenProfile }: Props) {
  const [tab, setTab] = useState<Tab>(partyKind);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [priceItemDialog, setPriceItemDialog] = useState<Item | null>(null);
  const [mergePrimary, setMergePrimary] = useState("");
  const [mergeDuplicate, setMergeDuplicate] = useState("");
  const [mergeConfirmed, setMergeConfirmed] = useState(false);
  const [itemName, setItemName] = useState("");
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [itemActive, setItemActive] = useState(true);
  const [itemCommissionBasis, setItemCommissionBasis] = useState("");
  const [itemCommissionRate, setItemCommissionRate] = useState("");
  const [unitName, setUnitName] = useState("");
  const [unitSymbol, setUnitSymbol] = useState("");
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [unitActive, setUnitActive] = useState(true);
  const [unitKg, setUnitKg] = useState("");
  const [kgWeights, setKgWeights] = useState<ItemUnitKg[]>([]);
  const [kgItem, setKgItem] = useState("");
  const [kgUnit, setKgUnit] = useState("");
  const [kgValue, setKgValue] = useState("");
  const [priceItem, setPriceItem] = useState("");
  const [priceUnit, setPriceUnit] = useState("");
  const [priceWholesaler, setPriceWholesaler] = useState("");
  const [price, setPrice] = useState("");
  const [enrollName, setEnrollName] = useState("");
  const [pendingRuleField, setPendingRuleField] = useState<"item" | "unit" | "wholesaler" | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    title: string; body: string; confirmLabel: string; action: () => Promise<void>;
  } | null>(null);

  function focusField(field: string) {
    window.setTimeout(() => {
      document
        .querySelector<HTMLInputElement>(`[data-field="${field}"] input`)
        ?.focus();
    }, 0);
  }

  /** Add from inside the price-rule dialog: keep the rule form and
   * come back to it with the new entry selected. */
  function openRuleAdd(field: "item" | "unit" | "wholesaler", name?: string) {
    setPendingRuleField(field);
    if (field === "item") {
      setEditingItem(null);
      setItemName(name ?? "");
      setItemActive(true);
      setItemCommissionBasis("");
      setItemCommissionRate("");
      setDialog("item");
    } else if (field === "unit") {
      setEditingUnit(null);
      setUnitName(name ?? "");
      setUnitSymbol("");
      setUnitActive(true);
      setUnitKg("");
      setDialog("unit");
    } else {
      setEnrollName(name ?? "");
      setPartyKind("wholesaler");
      setDialog("enroll");
    }
  }

  const [confirmDiscardDialog, setConfirmDiscardDialog] = useState(false);
  function dialogDirty() {
    if (dialog === "item") return editingItem ? itemName !== editingItem.name || itemActive !== editingItem.active || itemCommissionBasis !== (editingItem.commission_basis ?? "") || itemCommissionRate !== (editingItem.commission_rate ?? "") : itemName.trim().length > 0 || itemCommissionBasis !== "" || itemCommissionRate.trim().length > 0;
    if (dialog === "unit") return editingUnit ? unitName !== editingUnit.name || unitSymbol !== editingUnit.symbol || unitActive !== editingUnit.active || unitKg !== (editingUnit.kg_per_unit ?? "") : unitName.trim().length > 0 || unitSymbol.trim().length > 0 || unitKg.trim().length > 0;
    if (dialog === "kg") return Boolean(kgItem || kgUnit || kgValue.trim());
    if (dialog === "rule") return Boolean(priceItem || priceUnit || priceWholesaler || price.trim());
    if (dialog === "merge") return Boolean(mergePrimary || mergeDuplicate || mergeConfirmed);
    return false;
  }
  function closeDialog(force = false) {
    if (!force && dialogDirty()) {
      setConfirmDiscardDialog(true);
      return;
    }
    setConfirmDiscardDialog(false);
    if (pendingRuleField) {
      const field = pendingRuleField;
      setPendingRuleField(null);
      setDialog("rule");
      focusField(field);
      return;
    }
    setDialog(null);
  }
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [partyPage, setPartyPage] = useState(0);
  const [partyPageSize, setPartyPageSize] = useState(25);
  const [parties, setParties] = useState<Party[]>([]);
  const [partyTotal, setPartyTotal] = useState(0);
  const [itemPage, setItemPage] = useState(0);
  const [unitPage, setUnitPage] = useState(0);
  const [rulePage, setRulePage] = useState(0);
  const [listPageSize, setListPageSize] = useState(25);
  const seq = useRef(0);
  const itemValidation = useValidation(["name"]);
  const itemErrors: FieldErrors = { name: requiredText(itemName, "valEnterName") };
  const unitValidation = useValidation(["name", "symbol"]);
  const unitErrors: FieldErrors = {
    name: requiredText(unitName, "valEnterName"),
    symbol: requiredText(unitSymbol, "valEnterSymbol"),
  };
  const ruleValidation = useValidation(["item", "unit", "price"]);
  const ruleErrors: FieldErrors = {
    item: requiredSelect(priceItem, "valSelectItem"),
    unit: requiredSelect(priceUnit, "valSelectUnit"),
    price: positiveDecimal(price, "valEnterPrice", "valPricePositive"),
  };
  const mergeValidation = useValidation(["primary", "duplicate", "confirm"]);
  const mergeErrors: FieldErrors = {
    primary: requiredSelect(mergePrimary, "valSelectPrimary"),
    duplicate:
      requiredSelect(mergeDuplicate, "valSelectDuplicate") ??
      (mergePrimary && mergeDuplicate === mergePrimary ? "valSameParty" : undefined),
    confirm: mergeConfirmed ? undefined : "valConfirmMerge",
  };

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isDesktop()) return;
    const current = ++seq.current;
    api
      .listPartiesPage(partyKind, debounced, showInactive, partyPageSize, partyPage * partyPageSize)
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
  }, [partyKind, debounced, showInactive, partyPage, partyPageSize, refreshKey, notify, t]);

  useEffect(() => {
    if (!isDesktop()) return;
    let live = true;
    void api.listItemUnitKg().then((rows) => {
      if (live) setKgWeights(rows);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [refreshKey]);

  const { busy, run: runBusy } = useBusy();
  const dialogPanelRef = useModalFocus<HTMLDivElement>(() => { if (!busy) closeDialog(); }, dialog !== null);
  const priceDialogRef = useModalFocus<HTMLDivElement>(() => setPriceItemDialog(null), priceItemDialog !== null);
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

  useEffect(() => {
    if (!dialog) {
      itemValidation.reset();
      unitValidation.reset();
      ruleValidation.reset();
      mergeValidation.reset();
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || busy) return;
      if ((event.target as HTMLElement).closest?.(".picker.open")) return;
      closeDialog();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dialog, busy, pendingRuleField]);

  function pickTab(next: Tab) {
    setTab(next);
    setSearch("");
    setPartyPage(0);
    setItemPage(0);
    setUnitPage(0);
    setRulePage(0);
    if (next === "farmer" || next === "wholesaler") setPartyKind(next);
  }

  const needle = search.trim().toLowerCase();
  const allItems = items.filter(
    (item) => (showInactive || item.active) && item.name.toLowerCase().includes(needle),
  );
  const allUnits = units.filter(
    (unit) =>
      (showInactive || unit.active) &&
      `${unit.name} ${unit.symbol}`.toLowerCase().includes(needle),
  );
  const itemNameById = new Map(items.map((item) => [item.id, item.name]));
  const unitNameById = new Map(units.map((unit) => [unit.id, unit.name]));
  const wholesalerNameById = new Map(wholesalers.map((party) => [party.id, party.name]));
  const allRules = priceRules.filter((rule) =>
    `${itemNameById.get(rule.item_id) ?? ""} ${unitNameById.get(rule.unit_id) ?? ""} ${
      rule.wholesaler_id ? wholesalerNameById.get(rule.wholesaler_id) ?? "" : t.generalPrice
    }`
      .toLowerCase()
      .includes(needle),
  );
  const visibleItems = allItems.slice(itemPage * listPageSize, (itemPage + 1) * listPageSize);
  const visibleUnits = allUnits.slice(unitPage * listPageSize, (unitPage + 1) * listPageSize);
  const visibleRules = allRules.slice(rulePage * listPageSize, (rulePage + 1) * listPageSize);
  const mergePool = (partyKind === "farmer" ? farmers : wholesalers).filter(
    (party) => !party.merged_into_id,
  );

  const tabs: Array<{ id: Tab; label: string; icon: ReactNode }> = [
    { id: "farmer", label: t.farmers, icon: <LeafIcon size={16} /> },
    { id: "wholesaler", label: t.wholesalers, icon: <StoreIcon size={16} /> },
    { id: "item", label: t.items, icon: <BoxIcon size={16} /> },
    { id: "unit", label: t.units, icon: <BookIcon size={16} /> },
    { id: "kg", label: t.kgWeights, icon: <BookIcon size={16} /> },
    { id: "rule", label: t.priceRules, icon: <TagIcon size={16} /> },
  ];
  const primaryLabel =
    tab === "farmer"
      ? t.enrollFarmer
      : tab === "wholesaler"
        ? t.enrollWholesaler
        : tab === "item"
          ? t.addItem
          : tab === "unit"
            ? t.addUnit
            : tab === "kg"
              ? t.addKgWeight
              : t.addPriceRule;
  const tabHelp = tab === "rule" ? t.priceRulesHelp : tab === "item" || tab === "unit" ? t.itemsUnitsHelp : "";

  function openPrimary() {
    setPendingRuleField(null);
    setEnrollName("");
    if (tab === "farmer" || tab === "wholesaler") setDialog("enroll");
    else if (tab === "item") {
      setEditingItem(null);
      setItemName("");
      setItemActive(true);
      setItemCommissionBasis("");
      setItemCommissionRate("");
      setDialog("item");
    } else if (tab === "unit") {
      setEditingUnit(null);
      setUnitName("");
      setUnitSymbol("");
      setUnitActive(true);
      setUnitKg("");
      setDialog("unit");
    } else if (tab === "kg") {
      setKgItem("");
      setKgUnit("");
      setKgValue("");
      setDialog("kg");
    } else setDialog("rule");
  }

  const dialogTitle =
    dialog === "enroll"
      ? partyKind === "farmer"
        ? t.enrollFarmer
        : t.enrollWholesaler
      : dialog === "item"
        ? editingItem
          ? t.editItem
          : t.addItem
        : dialog === "unit"
          ? editingUnit
            ? t.editUnit
            : t.addUnit
          : dialog === "kg"
            ? t.addKgWeight
            : dialog === "rule"
              ? t.addPriceRule
              : t.mergeParties;

  return (
    <section className="panel master-panel" aria-label={t.masterData}>
      <SectionHeader icon={<BookIcon size={18} />} title={t.masterData} />
      <Tabs
        ariaLabel={t.masterData}
        active={tab}
        onChange={pickTab}
        tabs={tabs.map((entry) => ({ id: entry.id, label: <>{entry.icon} {entry.label}</> }))}
      />
      {tabHelp && <p className="hint">{tabHelp}</p>}
      <div className="master-toolbar">
        <SearchInput
          label={t.search}
          placeholder={t.search}
          clearLabel={t.clear}
          value={search}
          onChange={(value) => {
            setSearch(value);
            setPartyPage(0);
            setItemPage(0);
            setUnitPage(0);
            setRulePage(0);
          }}
        />
        {tab !== "rule" && (
          <Checkbox
            label={t.showInactive}
            checked={showInactive}
            onChange={(value) => {
              setShowInactive(value);
              setPartyPage(0);
              setItemPage(0);
              setUnitPage(0);
            }}
          />
        )}
        <ActionButton feedback={false} type="button" className="primary" onClick={openPrimary}>
          <PlusIcon size={15} /> {primaryLabel}
        </ActionButton>
      </div>

      {(tab === "farmer" || tab === "wholesaler") && (
        <>
          <ul className="rows compact-rows master-list">
            {parties.map((party) => (
              <li key={party.id}>
                <span className="master-row-main">
                  <PartyIdentity
                    partyId={party.id}
                    name={party.name}
                    code={party.code}
                    meta={`${party.merged_into_id ? t.merged : party.active ? t.active : t.inactive}${party.phone ? ` · ${localizeDigits(party.phone)}` : ""}`}
                    hasPhoto={party.has_photo}
                    avatarSize={30}
                    title={t.viewProfile}
                    onClick={() => onOpenProfile(party.id)}
                  />
                </span>
                <span className="master-row-balance">{partyBalanceLabel(t, party.kind, party.balance)}</span>
                {!party.merged_into_id && (
                  <button
                    type="button"
                    className={party.active ? "ghost danger icon-only" : "ghost icon-only"}
                    aria-label={party.active ? t.deactivate : t.activate}
                    title={party.active ? t.deactivate : t.activate}
                    disabled={busy}
                    onClick={() => {
                      if (!party.active) {
                        void run(() => api.updateParty(party, true), party.name);
                        return;
                      }
                      setConfirmAction({
                        title: t.deactivate,
                        body: fill(t.stopUsingBody, { name: party.name, code: party.code }),
                        confirmLabel: t.deactivate,
                        action: async () => {
                          await api.updateParty(party, false);
                          notify(fill(t.partyStopped, { name: party.name }), false, {
                            label: t.undo,
                            run: () => void run(() => api.updateParty(party, true), party.name),
                          });
                        },
                      });
                    }}
                  >
                    <PowerIcon size={14} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {parties.length === 0 && (
            <EmptyState
              icon={<UsersIcon size={18} />}
              text={
                search
                  ? t.noMatchingPeople
                  : tab === "farmer"
                    ? t.noFarmersYet
                    : t.noWholesalersYet
              }
              actionLabel={search ? t.clearSearch : primaryLabel}
              onAction={search ? () => setSearch("") : openPrimary}
            />
          )}
          <Pagination
            t={t}
            total={partyTotal}
            page={partyPage}
            pageSize={partyPageSize}
            onPage={setPartyPage}
            onPageSize={(size) => {
              setPartyPageSize(size);
              setPartyPage(0);
            }}
          />
          <div className="master-footer">
            <button
              type="button"
              className="text-action"
              onClick={() => {
                setMergePrimary("");
                setMergeDuplicate("");
                setMergeConfirmed(false);
                setDialog("merge");
              }}
            >
              <AlertIcon size={14} /> {t.mergeParties}
            </button>
          </div>
        </>
      )}

      {tab === "item" && (
        <>
          <ul className="rows compact-rows master-list">
            {visibleItems.map((item) => (
              <li key={item.id}>
                <span className="master-row-main">
                  <span className="master-row-icon">
                    <BoxIcon size={16} />
                  </span>
                  <span className="master-row-text">
                    {item.name}{" "}
                    <span className="master-row-meta">{item.active ? t.active : t.inactive}{item.commission_basis ? ` · ${t.commission} ${formatQuantity(item.commission_rate ?? "0")}${item.commission_basis === "percent" ? "%" : ` ${t.kg}`}` : ""}</span>
                  </span>
                </span>
                <button
                  type="button"
                  className="ghost icon-only"
                  aria-label={`${t.priceChanges}: ${item.name}`}
                  title={t.priceChanges}
                  onClick={() => setPriceItemDialog(item)}
                >
                  <ChartIcon size={14} />
                </button>
                <button
                  type="button"
                  className="ghost icon-only"
                  aria-label={`${t.edit} ${item.name}`}
                  title={t.edit}
                  onClick={() => {
                    setEditingItem(item);
                    setItemName(item.name);
                    setItemActive(item.active);
                    setItemCommissionBasis(item.commission_basis ?? "");
                    setItemCommissionRate(item.commission_rate ?? "");
                    setDialog("item");
                  }}
                >
                  <PencilIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
          {visibleItems.length === 0 && (
            <EmptyState
              icon={<BoxIcon size={18} />}
              text={search ? t.noMatchingPeople : t.noItemsMasterYet}
              actionLabel={search ? t.clearSearch : t.addItem}
              onAction={search ? () => setSearch("") : openPrimary}
            />
          )}
          <Pagination
            t={t}
            total={allItems.length}
            page={itemPage}
            pageSize={listPageSize}
            onPage={setItemPage}
            onPageSize={(size) => {
              setListPageSize(size);
              setItemPage(0);
            }}
          />
        </>
      )}

      {tab === "unit" && (
        <>
          <ul className="rows compact-rows master-list">
            {visibleUnits.map((unit) => (
              <li key={unit.id}>
                <span className="master-row-main">
                  <span className="master-row-icon">
                    <BookIcon size={16} />
                  </span>
                  <span className="master-row-text">
                    {unit.name}{" "}
                    <span className="master-row-meta">
                      {unit.symbol} · {unit.active ? t.active : t.inactive}{unit.kg_per_unit ? ` · ${formatQuantity(unit.kg_per_unit)} ${t.kg}` : ""}
                    </span>
                  </span>
                </span>
                <button
                  type="button"
                  className="ghost icon-only"
                  aria-label={`${t.edit} ${unit.name}`}
                  title={t.edit}
                  onClick={() => {
                    setEditingUnit(unit);
                    setUnitName(unit.name);
                    setUnitSymbol(unit.symbol);
                    setUnitActive(unit.active);
                    setUnitKg(unit.kg_per_unit ?? "");
                    setDialog("unit");
                  }}
                >
                  <PencilIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
          {visibleUnits.length === 0 && (
            <EmptyState
              icon={<BookIcon size={18} />}
              text={search ? t.noMatchingPeople : t.noUnitsYet}
              actionLabel={search ? t.clearSearch : t.addUnit}
              onAction={search ? () => setSearch("") : openPrimary}
            />
          )}
          <Pagination
            t={t}
            total={allUnits.length}
            page={unitPage}
            pageSize={listPageSize}
            onPage={setUnitPage}
            onPageSize={(size) => {
              setListPageSize(size);
              setUnitPage(0);
            }}
          />
        </>
      )}

      {tab === "kg" && (
        <>
          <ul className="rows compact-rows master-list">
            {kgWeights
              .filter((row) => `${row.item_name} ${row.unit_name}`.toLowerCase().includes(needle))
              .map((row) => (
                <li key={`${row.item_id}-${row.unit_id}`}>
                  <span className="master-row-main">
                    <span className="master-row-icon"><BookIcon size={16} /></span>
                    <span className="master-row-text">
                      {row.item_name} / {row.unit_name}{" "}
                      <span className="master-row-meta">{formatQuantity(row.kg_per_unit)} {t.kg}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    className="ghost danger icon-only"
                    aria-label={t.removeKgWeight}
                    title={t.removeKgWeight}
                    disabled={busy}
                    onClick={() =>
                      setConfirmAction({
                        title: t.removeKgWeight,
                        body: `${row.item_name} / ${row.unit_name} · ${formatQuantity(row.kg_per_unit)} ${t.kg}`,
                        confirmLabel: t.removeKgWeight,
                        action: async () => {
                          await api.deleteItemUnitKg(row.item_id, row.unit_id);
                          setKgWeights(await api.listItemUnitKg());
                        },
                      })
                    }
                  >
                    <TrashIcon size={14} />
                  </button>
                </li>
              ))}
          </ul>
          {kgWeights.length === 0 && (
            <EmptyState icon={<BookIcon size={18} />} text={t.noKgWeights} actionLabel={t.addKgWeight} onAction={openPrimary} />
          )}
        </>
      )}

      {tab === "rule" && (
        <>
          <ul className="rows compact-rows master-list">
            {visibleRules.map((rule) => (
              <li key={rule.id}>
                <span className="master-row-main">
                  <span className="master-row-icon">
                    <TagIcon size={16} />
                  </span>
                  <span className="master-row-text">
                    {itemNameById.get(rule.item_id) ?? rule.item_id} /{" "}
                    {unitNameById.get(rule.unit_id) ?? rule.unit_id}{" "}
                    <span className="master-row-meta">
                      {rule.wholesaler_id
                        ? (wholesalerNameById.get(rule.wholesaler_id) ?? rule.wholesaler_id)
                        : t.generalPrice}
                    </span>
                  </span>
                </span>
                <span className="master-row-balance">{formatMoney(rule.price)}</span>
                <button
                  type="button"
                  className="ghost danger icon-only"
                  aria-label={t.delete}
                  title={t.delete}
                  disabled={busy}
                  onClick={() =>
                    setConfirmAction({
                      title: t.deleteSetPrice,
                      body: fill(t.deleteSetPriceBody, {
                        item: itemNameById.get(rule.item_id) ?? rule.item_id,
                        unit: unitNameById.get(rule.unit_id) ?? rule.unit_id,
                        who: rule.wholesaler_id
                          ? (wholesalerNameById.get(rule.wholesaler_id) ?? rule.wholesaler_id)
                          : t.generalPrice,
                        amount: formatMoney(rule.price),
                      }),
                      confirmLabel: t.deleteSetPrice,
                      action: async () => {
                        await api.deletePriceRule(rule.id);
                        notify(t.setPriceDeleted, false, {
                          label: t.undo,
                          run: () => {
                            void run(
                              () => api.setPriceRule(rule.item_id, rule.unit_id, rule.wholesaler_id, rule.price),
                              t.setPriceDeleted,
                            );
                          },
                        });
                      },
                    })
                  }
                >
                  <TrashIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
          {visibleRules.length === 0 && (
            <EmptyState
              icon={<TagIcon size={18} />}
              text={search ? t.noMatchingPeople : t.noPriceRulesMasterYet}
              actionLabel={search ? t.clearSearch : t.addPriceRule}
              onAction={search ? () => setSearch("") : openPrimary}
            />
          )}
          <Pagination
            t={t}
            total={allRules.length}
            page={rulePage}
            pageSize={listPageSize}
            onPage={setRulePage}
            onPageSize={(size) => {
              setListPageSize(size);
              setRulePage(0);
            }}
          />
        </>
      )}

      {dialog && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => {
            if (!busy) closeDialog();
          }}
        >
          <div
            ref={dialogPanelRef}
            tabIndex={-1}
            className="modal-panel"
            role="dialog"
            aria-modal="true"
            aria-label={dialogTitle}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="panel-head">
              <h2>{dialogTitle}</h2>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                disabled={busy}
                onClick={() => closeDialog()}
              >
                <XIcon />
              </button>
            </div>

            {dialog === "enroll" && (
              <Enrollment
                key={partyKind}
                t={t}
                locale={locale}
                dateFormat={dateFormat}
                kind={partyKind}
                date={date}
                autoFocus
                initialName={enrollName}
                notify={notify}
                onEnrolled={async (party) => {
                  if (pendingRuleField === "wholesaler") {
                    setPriceWholesaler(party.id);
                    setPendingRuleField(null);
                    setDialog("rule");
                    await onChanged();
                    focusField("price");
                    return;
                  }
                  setDialog(null);
                  await onChanged();
                }}
              />
            )}

            {dialog === "item" && (
              <form
                noValidate
                ref={itemValidation.formRef}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!itemValidation.attempt(itemErrors)) return;
                  const name = itemName.trim();
                  const active = itemActive;
                  const editing = editingItem;
                  const returning = pendingRuleField === "item";
                  const saveItem = () => run(async () => {
                    if (editing) {
                      await api.updateItem(editing.id, name, active);
                      await api.setItemCommission(
                        editing.id,
                        itemCommissionBasis ? (itemCommissionBasis as ChargeBasis) : null,
                        itemCommissionBasis ? itemCommissionRate.trim() || "0" : null,
                      );
                      setDialog(null);
                    } else {
                      const item = await api.createItem(name);
                      if (itemCommissionBasis) {
                        await api.setItemCommission(item.id, itemCommissionBasis as ChargeBasis, itemCommissionRate.trim() || "0");
                      }
                      if (pendingRuleField === "item") {
                        setPriceItem(item.id);
                        setPendingRuleField(null);
                        setDialog("rule");
                      } else setDialog(null);
                    }
                  }, name).then(() => {
                    if (returning) focusField("unit");
                  });
                  if (editing?.active && !active) {
                    setConfirmAction({
                      title: t.deactivate,
                      body: fill(t.stopItemBody, { name }),
                      confirmLabel: t.deactivate,
                      action: async () => { await saveItem(); },
                    });
                  } else void saveItem();
                }}
              >
                <TextField
                  label={t.item}
                  required
                  autoFocus
                  field="name"
                  error={itemValidation.visible(itemErrors, t, "name")}
                  value={itemName}
                  onBlur={() => itemValidation.touch("name")}
                  onChange={setItemName}
                />
                <SearchableSelect
                  label={t.commissionOverride}
                  value={itemCommissionBasis}
                  searchable={false}
                  clearable
                  placeholder={t.noOverride}
                  clearLabel={t.clear}
                  options={[
                    { value: "percent", label: t.basisPercent },
                    { value: "per_kg", label: t.basisPerKg },
                  ]}
                  onChange={setItemCommissionBasis}
                />
                {itemCommissionBasis && (
                  <TextField label={t.overrideRate} field="itemCommissionRate" numeric="quantity" value={itemCommissionRate} onChange={setItemCommissionRate} />
                )}
                {editingItem && (
                  <Checkbox label={t.active} checked={itemActive} onChange={setItemActive} />
                )}
                <div className="dialog-actions">
                  <button type="button" className="ghost" onClick={() => closeDialog()}>
                    {t.cancel}
                  </button>
                  <ActionButton className="primary" type="submit" disabled={busy}>
                    {editingItem ? t.edit : t.addItem}
                  </ActionButton>
                </div>
              </form>
            )}

            {dialog === "unit" && (
              <form
                noValidate
                ref={unitValidation.formRef}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!unitValidation.attempt(unitErrors)) return;
                  const name = unitName.trim();
                  const symbol = unitSymbol.trim();
                  const active = unitActive;
                  const editing = editingUnit;
                  const returning = pendingRuleField === "unit";
                  const saveUnit = () => run(async () => {
                    if (editing) {
                      await api.updateUnit(editing.id, name, symbol, active);
                      await api.setUnitKg(editing.id, unitKg.trim() || null);
                      setDialog(null);
                    } else {
                      const unit = await api.createUnit(name, symbol);
                      if (unitKg.trim()) await api.setUnitKg(unit.id, unitKg.trim());
                      if (pendingRuleField === "unit") {
                        setPriceUnit(unit.id);
                        setPendingRuleField(null);
                        setDialog("rule");
                      } else setDialog(null);
                    }
                  }, name).then(() => {
                    if (returning) focusField("wholesaler");
                  });
                  if (editing?.active && !active) {
                    setConfirmAction({
                      title: t.deactivate,
                      body: fill(t.stopUnitBody, { name }),
                      confirmLabel: t.deactivate,
                      action: async () => { await saveUnit(); },
                    });
                  } else void saveUnit();
                }}
              >
                <TextField
                  label={t.unit}
                  required
                  autoFocus={!unitName || Boolean(editingUnit)}
                  field="name"
                  error={unitValidation.visible(unitErrors, t, "name")}
                  value={unitName}
                  onBlur={() => unitValidation.touch("name")}
                  onChange={setUnitName}
                />
                <TextField
                  label={t.unitSymbol}
                  required
                  autoFocus={Boolean(unitName) && !editingUnit}
                  field="symbol"
                  error={unitValidation.visible(unitErrors, t, "symbol")}
                  value={unitSymbol}
                  onBlur={() => unitValidation.touch("symbol")}
                  onChange={setUnitSymbol}
                />
                <TextField label={t.kgPerUnit} field="unitKg" numeric="quantity" value={unitKg} onChange={setUnitKg} />
                {editingUnit && (
                  <Checkbox label={t.active} checked={unitActive} onChange={setUnitActive} />
                )}
                <div className="dialog-actions">
                  <button type="button" className="ghost" onClick={() => closeDialog()}>
                    {t.cancel}
                  </button>
                  <ActionButton className="primary" type="submit" disabled={busy}>
                    {editingUnit ? t.edit : t.addUnit}
                  </ActionButton>
                </div>
              </form>
            )}

            {dialog === "kg" && (
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!kgItem || !kgUnit || !kgValue.trim()) {
                    notify(t.valCheckFields, true);
                    return;
                  }
                  void run(async () => {
                    await api.setItemUnitKg(kgItem, kgUnit, kgValue.trim());
                    setKgWeights(await api.listItemUnitKg());
                    setDialog(null);
                  }, t.saveKgWeight);
                }}
              >
                <SearchableSelect
                  label={t.item}
                  emptyText={t.noItemsPicker}
                  noMatchText={t.noMatch}
                  value={kgItem}
                  required
                  placeholder={t.search}
                  options={items.filter((item) => item.active).map((item) => ({ value: item.id, label: item.name }))}
                  field="kgItem"
                  onChange={setKgItem}
                />
                <SearchableSelect
                  label={t.unit}
                  emptyText={t.noUnitsPicker}
                  noMatchText={t.noMatch}
                  value={kgUnit}
                  required
                  placeholder={t.search}
                  options={units.filter((unit) => unit.active).map((unit) => ({ value: unit.id, code: unit.symbol, label: unit.name }))}
                  field="kgUnit"
                  onChange={setKgUnit}
                />
                <TextField label={t.kgPerPack} field="kgValue" numeric="quantity" required value={kgValue} onChange={setKgValue} />
                <div className="dialog-actions">
                  <button type="button" className="ghost" onClick={() => closeDialog()}>{t.cancel}</button>
                  <ActionButton className="primary" type="submit" disabled={busy}>{t.saveKgWeight}</ActionButton>
                </div>
              </form>
            )}

            {dialog === "rule" && (
              <form
                noValidate
                ref={ruleValidation.formRef}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!ruleValidation.attempt(ruleErrors)) {
                    notify(t.valCheckFields, true);
                    return;
                  }
                  void run(async () => {
                    await api.setPriceRule(priceItem, priceUnit, priceWholesaler || null, price);
                    setDialog(null);
                  }, t.setPrice);
                }}
              >
                <SearchableSelect
                  label={t.item}
                  emptyText={t.noItemsPicker}
                  noMatchText={t.noMatch}
                  value={priceItem}
                  required
                  placeholder={t.search}
                  options={items
                    .filter((item) => item.active)
                    .map((item) => ({ value: item.id, label: item.name }))}
                  addLabel={t.addItem}
                  addText={t.add}
                  onAdd={(name) => openRuleAdd("item", name)}
                  onCreate={(name) => openRuleAdd("item", name)}
                  field="item"
                  error={ruleValidation.visible(ruleErrors, t, "item")}
                  onBlur={() => ruleValidation.touch("item")}
                  onChange={setPriceItem}
                />
                <SearchableSelect
                  label={t.unit}
                  emptyText={t.noUnitsPicker}
                  noMatchText={t.noMatch}
                  value={priceUnit}
                  required
                  placeholder={t.search}
                  options={units
                    .filter((unit) => unit.active)
                    .map((unit) => ({ value: unit.id, code: unit.symbol, label: unit.name }))}
                  addLabel={t.addUnit}
                  addText={t.add}
                  onAdd={(name) => openRuleAdd("unit", name)}
                  onCreate={(name) => openRuleAdd("unit", name)}
                  field="unit"
                  error={ruleValidation.visible(ruleErrors, t, "unit")}
                  onBlur={() => ruleValidation.touch("unit")}
                  onChange={setPriceUnit}
                />
                <SearchableSelect
                  label={t.wholesaler}
                  emptyText={t.noWholesalersPicker}
                  noMatchText={t.noMatch}
                  value={priceWholesaler}
                  clearable
                  placeholder={t.generalPrice}
                  clearLabel={t.clear}
                  optionsLabel={t.options}
                  options={wholesalers.filter((party) => party.active).map((party) => partyOption(t, party))}
                  addLabel={t.enrollWholesaler}
                  addText={t.add}
                  onAdd={(name) => openRuleAdd("wholesaler", name)}
                  onCreate={(name) => openRuleAdd("wholesaler", name)}
                  field="wholesaler"
                  onChange={setPriceWholesaler}
                />
                <TextField
                  label={t.unitPrice}
                  required
                  inputMode="decimal" numeric="money"
                  field="price"
                  error={ruleValidation.visible(ruleErrors, t, "price")}
                  value={price}
                  onBlur={() => ruleValidation.touch("price")}
                  onChange={setPrice}
                />
                <div className="dialog-actions">
                  <button type="button" className="ghost" onClick={() => closeDialog()}>
                    {t.cancel}
                  </button>
                  <ActionButton className="primary" type="submit" disabled={busy}>
                    {t.setPrice}
                  </ActionButton>
                </div>
              </form>
            )}

            {dialog === "merge" && (
              <form
                noValidate
                ref={mergeValidation.formRef}
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!mergeValidation.attempt(mergeErrors)) {
                    notify(t.valCheckFields, true);
                    return;
                  }
                  void run(async () => {
                    const merged = await api.mergeParties(
                      mergePrimary,
                      mergeDuplicate,
                      "duplicate enrollment",
                    );
                    setDialog(null);
                    return merged;
                  }, t.merge);
                }}
              >
                <p className="merge-warning">
                  <AlertIcon size={15} /> {t.mergeHelp}
                </p>
                <SearchableSelect
                  label={t.mergeInto}
                  emptyText={t.noPeoplePicker}
                  noMatchText={t.noMatch}
                  value={mergePrimary}
                  clearable
                  placeholder={t.search}
                  clearLabel={t.clear}
                  optionsLabel={t.options}
                  options={mergePool.filter((party) => party.active).map((party) => partyOption(t, party))}
                  required
                  field="primary"
                  error={mergeValidation.visible(mergeErrors, t, "primary")}
                  onBlur={() => mergeValidation.touch("primary")}
                  onChange={setMergePrimary}
                />
                <SearchableSelect
                  label={t.mergeDuplicate}
                  emptyText={t.noPeoplePicker}
                  noMatchText={t.noMatch}
                  value={mergeDuplicate}
                  clearable
                  placeholder={t.search}
                  clearLabel={t.clear}
                  optionsLabel={t.options}
                  options={mergePool.filter((party) => party.id !== mergePrimary).map((party) => partyOption(t, party))}
                  required
                  field="duplicate"
                  error={mergeValidation.visible(mergeErrors, t, "duplicate")}
                  onBlur={() => mergeValidation.touch("duplicate")}
                  onChange={setMergeDuplicate}
                />
                {mergePrimary && mergeDuplicate && (
                  <p className="hint">
                    {t.balance}:{" "}
                    {formatMoney(
                      (
                        Number(mergePool.find((party) => party.id === mergePrimary)?.balance ?? 0) +
                        Number(mergePool.find((party) => party.id === mergeDuplicate)?.balance ?? 0)
                      ),
                    )}
                  </p>
                )}
                <div className="confirm-row"><Checkbox label={t.mergeConfirm} checked={mergeConfirmed} field="confirm" error={mergeValidation.visible(mergeErrors, t, "confirm")} onChange={setMergeConfirmed} /></div>
                <div className="dialog-actions">
                  <button type="button" className="ghost" onClick={() => closeDialog()}>
                    {t.cancel}
                  </button>
                  <ActionButton type="submit" className="danger-solid" disabled={busy}>
                    {t.merge}
                  </ActionButton>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {confirmDiscardDialog && (
        <ConfirmDialog
          t={t}
          title={t.discardChanges}
          body={t.discardChanges}
          confirmLabel={t.discard}
          busy={busy}
          onCancel={() => setConfirmDiscardDialog(false)}
          onConfirm={() => closeDialog(true)}
        />
      )}
      {confirmAction && (
        <ConfirmDialog
          t={t}
          title={confirmAction.title}
          body={confirmAction.body}
          confirmLabel={confirmAction.confirmLabel}
          busy={busy}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => {
            const action = confirmAction.action;
            setConfirmAction(null);
            void runBusy(async () => {
              try {
                await action();
                await onChanged();
              } catch (error) {
                notify(errorText(error, t), true);
              }
            });
          }}
        />
      )}
      {priceItemDialog && (
        <div
          className="modal-backdrop"
          role="presentation"
          onClick={() => setPriceItemDialog(null)}
        >
          <div
            ref={priceDialogRef}
            tabIndex={-1}
            className="modal-panel price-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={`${t.priceChanges}: ${priceItemDialog.name}`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="panel-head">
              <h2>{t.priceChanges}: {priceItemDialog.name}</h2>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                onClick={() => setPriceItemDialog(null)}
              >
                <XIcon />
              </button>
            </div>
            <PriceHistoryPanel
              t={t}
              locale={locale ?? "en"}
              dateFormat={dateFormat}
              items={items}
              fixedItem={{ id: priceItemDialog.id, name: priceItemDialog.name }}
              refreshKey={refreshKey}
              notify={notify}
            />
          </div>
        </div>
      )}

    </section>
  );
}
