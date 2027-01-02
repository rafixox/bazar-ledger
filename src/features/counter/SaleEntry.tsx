import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  api,
  isDesktop,
  type Item,
  type Party,
  type PartyKind,
  type Sale,
  type SaleDraft,
  type ArotSettings,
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
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatDisplayTime,
  type DateFormatPreference,
  type TimeFormatPreference,
} from "../../shared/date/dateFormat";
import { partyOption } from "../../shared/party/partyBalance";
import {
  commissionAmountFromPercent,
  commissionDetailLabel,
  commissionExceedsGross,
  commissionPercentExceeds100,
  commissionPercentFromAmount,
  grossFromSaleLines,
  normalizeCommissionAmount,
} from "../../shared/arot/commission";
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
import { ActionButton, reportActionResult } from "../../shared/ui/ActionButton";
import type { SnackbarAction } from "../../shared/ui/Snackbar";
import {
  PostSalePaymentDialog,
  type PostSalePaymentContext,
} from "./PostSalePaymentDialog";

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
  timeFormat?: TimeFormatPreference | undefined;
  date: string;
  farmers: Party[];
  wholesalers: Party[];
  items: Item[];
  units: Unit[];
  onSaved: () => Promise<void>;
  notify: (
    message: string,
    error?: boolean,
    action?: SnackbarAction | SnackbarAction[],
    options?: { kind?: "success" | "error" | "info"; actionResult?: boolean },
  ) => void;
  editing: Sale | null;
  onResumeDraftDate?: (date: string) => void;
  refreshKey?: number;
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


function draftSnapshot(values: {
  farmerId: string;
  wholesalerId: string;
  date: string;
  note: string;
  manualCommission: string;
  commissionPercent: string;
  commissionAmount: string;
  commissionPending: boolean;
  lines: Array<{ itemId: string; unitId: string; quantity: string; unitPrice: string; manualPrice: boolean }>;
}): string {
  return JSON.stringify(values);
}

export function SaleEntry({
  t,
  locale = "en",
  dateFormat,
  timeFormat,
  date,
  farmers,
  wholesalers,
  items,
  units,
  onSaved,
  notify,
  editing,
  onResumeDraftDate,
  refreshKey = 0,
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
  const [arotSettings, setArotSettings] = useState<ArotSettings | null>(null);
  const [commissionPercent, setCommissionPercent] = useState("");
  const [commissionAmount, setCommissionAmount] = useState("");
  const [commissionIntent, setCommissionIntent] = useState<"percent" | "amount" | null>(null);
  const [commissionTouched, setCommissionTouched] = useState(false);
  const [commissionPending, setCommissionPending] = useState(false);
  const [preview, setPreview] = useState<SalePreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [drafts, setDrafts] = useState<SaleDraft[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState("");
  const [draftBaseline, setDraftBaseline] = useState("");
  const [draftStaleWarning, setDraftStaleWarning] = useState("");
  const [confirmCancelSale, setConfirmCancelSale] = useState(false);
  const [pendingResume, setPendingResume] = useState<SaleDraft | null>(null);
  const [discardDraftTarget, setDiscardDraftTarget] = useState<SaleDraft | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [postSalePayment, setPostSalePayment] = useState<{
    mode: "pay" | "advance";
    context: PostSalePaymentContext;
  } | null>(null);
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
    "commissionPercent",
    "commissionAmount",
  ]);
  const errors: FieldErrors = {
    farmer: requiredSelect(farmerId, "valSelectFarmer"),
    wholesaler: requiredSelect(wholesalerId, "valSelectWholesaler"),
    note: maxLength(note, 500, "valNoteTooLong"),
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

  const draftsPanelRef = useModalFocus<HTMLDivElement>(() => setDraftsOpen(false), draftsOpen);
  const pendingResumePanelRef = useModalFocus<HTMLDivElement>(() => setPendingResume(null), pendingResume !== null);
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
      const editingAmount = editing.commission_override_amount ?? editing.commission_total ?? "0";
      setCommissionAmount(normalizeCommissionAmount(editingAmount));
      setCommissionPercent(commissionPercentFromAmount(editing.total, editingAmount));
      setCommissionIntent(editing.commission_override_amount ? "amount" : null);
      setCommissionTouched(false);
      setCommissionPending(false);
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


  const grossExact = grossFromSaleLines(lines);
  const grossForCommission =
    parseDecimalInput(grossExact) > 0 ? grossExact : preview?.gross_total ?? editing?.total ?? "0.00";
  if (commissionPercent.trim() && commissionPercentExceeds100(commissionPercent)) {
    errors.commissionPercent = "errCommissionPercentTooMuch";
  }
  if (
    commissionAmount.trim() &&
    parseDecimalInput(grossForCommission) > 0 &&
    commissionExceedsGross(grossForCommission, commissionAmount)
  ) {
    errors.commissionAmount = "errCommissionTooMuch";
  }
  if (commissionPending && !errors.commissionAmount) {
    errors.commissionAmount = "commissionPressAdd";
  }

  const currentSnapshot = draftSnapshot({
    farmerId,
    wholesalerId,
    date,
    note,
    manualCommission,
    commissionPercent,
    commissionAmount,
    commissionPending,
    lines: lines.map((line) => ({
      itemId: line.itemId,
      unitId: line.unitId,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      manualPrice: line.manualPrice,
    })),
  });
  const formEmpty =
    !farmerId &&
    !wholesalerId &&
    !note.trim() &&
    !manualCommission.trim() &&
    !commissionTouched &&
    lines.every((line) => !line.itemId && !line.unitId && !line.quantity.trim() && !line.unitPrice.trim());
  const formDirty = !editing && !formEmpty && currentSnapshot !== draftBaseline;

  async function refreshDrafts() {
    if (!isDesktop()) return;
    try {
      setDrafts(await api.listSaleDrafts());
    } catch (error) {
      notify(errorText(error, t), true, undefined, { actionResult: false });
    }
  }

  useEffect(() => {
    void refreshDrafts();
    // Reload after restore/import/settings refresh too; save,
    // discard, and sale refresh the list after their own changes.
  }, [refreshKey]);

  useEffect(() => {
    if (!isDesktop()) return;
    let live = true;
    void api
      .arotSettings()
      .then((settings) => {
        if (live) setArotSettings(settings);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [refreshKey]);

  // Inline commission two-way sync. Untouched fields follow the
  // Settings/preview commission; typed fields update each other;
  // an applied percent recalculates when lines change, while an
  // applied amount stays fixed and its percent equivalent updates.
  useEffect(() => {
    const gross = grossForCommission;
    const hasGross = parseDecimalInput(gross) > 0;
    if (manualCommission.trim() && !commissionPending) {
      if (commissionIntent === "percent" && hasGross && commissionPercent.trim()) {
        const amount = commissionAmountFromPercent(gross, commissionPercent);
        if (amount && amount !== commissionAmount) setCommissionAmount(amount);
        if (amount && amount !== manualCommission) setManualCommission(amount);
      } else if (commissionIntent === "amount" && hasGross) {
        const percent = commissionPercentFromAmount(gross, manualCommission);
        if (percent !== commissionPercent) setCommissionPercent(percent);
      }
      return;
    }
    if (commissionTouched || commissionPending) {
      if (!hasGross) return;
      if (commissionIntent === "percent" && commissionPercent.trim()) {
        const amount = commissionAmountFromPercent(gross, commissionPercent);
        if (amount !== commissionAmount) setCommissionAmount(amount);
      } else if (commissionIntent === "amount" && commissionAmount.trim()) {
        const percent = commissionPercentFromAmount(gross, commissionAmount);
        if (percent !== commissionPercent) setCommissionPercent(percent);
      }
      return;
    }
    if (preview) {
      const amount = normalizeCommissionAmount(preview.commission_total);
      const percent =
        preview.commission_mode === "full_sale" && preview.commission_basis === "percent" && preview.commission_rate
          ? preview.commission_rate
          : commissionPercentFromAmount(preview.gross_total, amount);
      if (amount !== commissionAmount) setCommissionAmount(amount);
      if (percent !== commissionPercent) setCommissionPercent(percent);
      return;
    }
    if (!arotSettings || editing) return;
    if (!arotSettings.commission_enabled) {
      if (commissionPercent !== "0") setCommissionPercent("0");
      if (commissionAmount !== "0.00") setCommissionAmount("0.00");
    } else if (arotSettings.commission_basis === "percent") {
      if (commissionPercent !== arotSettings.commission_rate) {
        setCommissionPercent(arotSettings.commission_rate);
      }
      const amount = hasGross
        ? commissionAmountFromPercent(gross, arotSettings.commission_rate)
        : "0.00";
      if (amount !== commissionAmount) setCommissionAmount(amount);
    } else if (commissionPercent || commissionAmount) {
      // Per-kg needs the preview amount before an equivalent percent
      // can be shown; never guess it from gross alone.
      setCommissionPercent("");
      setCommissionAmount("");
    }
  }, [
    arotSettings,
    commissionAmount,
    commissionIntent,
    commissionPending,
    commissionPercent,
    commissionTouched,
    editing,
    grossForCommission,
    manualCommission,
    preview,
  ]);

  function commissionBaselineAmount(): string {
    if (manualCommission.trim()) return normalizeCommissionAmount(manualCommission);
    if (preview) return normalizeCommissionAmount(preview.commission_total);
    if (arotSettings?.commission_enabled && arotSettings.commission_basis === "percent") {
      return commissionAmountFromPercent(grossForCommission, arotSettings.commission_rate);
    }
    return "0.00";
  }

  function changeCommissionPercent(value: string) {
    setCommissionTouched(true);
    setCommissionIntent("percent");
    setCommissionPercent(value);
    validation.touch("commissionPercent");
    if (!value.trim()) {
      setCommissionAmount("");
      setCommissionPending(true);
      return;
    }
    const amount = parseDecimalInput(grossForCommission) > 0
      ? commissionAmountFromPercent(grossForCommission, value)
      : "";
    setCommissionAmount(amount);
    setCommissionPending(!amount || amount !== commissionBaselineAmount());
  }

  function changeCommissionAmount(value: string) {
    setCommissionTouched(true);
    setCommissionIntent("amount");
    setCommissionAmount(value);
    validation.touch("commissionAmount");
    if (!value.trim()) {
      setCommissionPercent("");
      setCommissionPending(true);
      return;
    }
    const percent = parseDecimalInput(grossForCommission) > 0
      ? commissionPercentFromAmount(grossForCommission, value)
      : "";
    setCommissionPercent(percent);
    setCommissionPending(normalizeCommissionAmount(value) !== commissionBaselineAmount());
  }

  function validateCommissionFields(): boolean {
    validation.touch("commissionPercent");
    validation.touch("commissionAmount");
    if (parseDecimalInput(grossForCommission) <= 0) {
      notify(t.errCommissionNeedsSale, true);
      focusField(lines[0] ? `quantity-${lines[0].id}` : "farmer");
      return false;
    }
    if (!commissionPercent.trim() && !commissionAmount.trim()) {
      notify(t.errCommissionEnter, true);
      focusField("commissionPercent");
      return false;
    }
    if (commissionPercentExceeds100(commissionPercent)) {
      notify(t.errCommissionPercentTooMuch, true);
      focusField("commissionPercent");
      return false;
    }
    if (commissionExceedsGross(grossForCommission, commissionAmount)) {
      notify(t.errCommissionTooMuch, true);
      focusField("commissionAmount");
      return false;
    }
    return true;
  }

  function addCommission() {
    if (!validateCommissionFields()) {
      reportActionResult("failure");
      return;
    }
    const amount = normalizeCommissionAmount(commissionAmount || "0");
    const percent = commissionPercent || commissionPercentFromAmount(grossForCommission, amount);
    setCommissionAmount(amount);
    setCommissionPercent(percent);
    setManualCommission(amount);
    if (!editing) setManualReason("");
    setCommissionIntent(
      commissionIntent ??
        (arotSettings?.commission_enabled && arotSettings.commission_basis === "percent"
          ? "percent"
          : "amount"),
    );
    setCommissionTouched(true);
    setCommissionPending(false);
    reportActionResult("success");
    notify(
      fill(t.commissionAdded, {
        amount: formatMoney(amount),
        percent: formatQuantity(percent || "0"),
      }),
    );
  }

  function useSettingsCommission() {
    setManualCommission("");
    if (!editing) setManualReason("");
    setCommissionIntent(null);
    setCommissionTouched(false);
    setCommissionPending(false);
    setPreview(null);
    setPreviewError("");
    notify(t.changesSaved, false, undefined, { actionResult: false });
  }

  function clearSaleForm() {
    setFarmerId("");
    setWholesalerId("");
    setNote("");
    setManualCommission("");
    setManualReason("");
    setCommissionIntent(null);
    setCommissionTouched(false);
    setCommissionPending(false);
    setCommissionPercent(
      arotSettings?.commission_enabled && arotSettings.commission_basis === "percent"
        ? arotSettings.commission_rate
        : arotSettings?.commission_enabled
          ? ""
          : "0",
    );
    setCommissionAmount("0.00");
    setLines([newLine()]);
    setPreview(null);
    setPreviewError("");
    setServerField(undefined);
    setDraftId(null);
    setDraftSavedAt("");
    setDraftBaseline("");
    setDraftStaleWarning("");
    validation.reset();
    focusField("farmer");
  }

  async function saveDraft(): Promise<boolean> {
    if (formEmpty) {
      notify(t.draftEmpty, true);
      return false;
    }
    if (!isDesktop()) {
      notify(t.desktopRequired, true);
      return false;
    }
    if (commissionPending && !validateCommissionFields()) return false;
    const draftManualCommission = commissionPending
      ? normalizeCommissionAmount(commissionAmount || "0")
      : manualCommission.trim();
    setSavingDraft(true);
    try {
      const saved = await api.saveSaleDraft({
        id: draftId,
        farmer_id: farmerId || null,
        wholesaler_id: wholesalerId || null,
        business_date: date,
        note: note.trim(),
        manual_commission: draftManualCommission,
        lines: lines.map((line) => ({
          item_id: line.itemId || null,
          unit_id: line.unitId || null,
          quantity: line.quantity.trim(),
          unit_price: line.unitPrice.trim(),
          manual_price: line.manualPrice,
        })),
      });
      if (commissionPending) {
        setManualCommission(draftManualCommission);
        setCommissionAmount(draftManualCommission);
        setCommissionPending(false);
      }
      setDraftId(saved.id);
      setDraftSavedAt(saved.updated_at);
      setDraftBaseline(
        draftSnapshot({
          farmerId,
          wholesalerId,
          date,
          note,
          manualCommission: draftManualCommission,
          commissionPercent,
          commissionAmount: draftManualCommission || commissionAmount,
          commissionPending: false,
          lines: lines.map((line) => ({
            itemId: line.itemId,
            unitId: line.unitId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            manualPrice: line.manualPrice,
          })),
        }),
      );
      await refreshDrafts();
      notify(
        `${draftId ? t.draftUpdated : t.draftSaved} · ${formatDisplayTime(saved.updated_at, locale, timeFormat)}`,
      );
      return true;
    } catch (error) {
      notify(errorText(error, t), true);
      return false;
    } finally {
      setSavingDraft(false);
    }
  }

  function cancelSaleEntry() {
    if (formEmpty) {
      clearSaleForm();
      return;
    }
    if (!formDirty) {
      clearSaleForm();
      return;
    }
    setConfirmCancelSale(true);
  }

  function resumeDraft(draft: SaleDraft) {
    const resumedLines = draft.lines.length
      ? draft.lines.map((line) =>
          newLine({
            itemId: line.item_id ?? "",
            unitId: line.unit_id ?? "",
            quantity: line.quantity,
            unitPrice: line.unit_price,
            manualPrice: line.manual_price,
            suggestedPrice: false,
          }),
        )
      : [newLine()];
    setFarmerId(draft.farmer_id ?? "");
    setWholesalerId(draft.wholesaler_id ?? "");
    setNote(draft.note);
    setManualCommission(draft.manual_commission);
    setManualReason("");
    setCommissionAmount(
      draft.manual_commission ? normalizeCommissionAmount(draft.manual_commission) : "",
    );
    setCommissionPercent(
      draft.manual_commission
        ? commissionPercentFromAmount(draft.total, draft.manual_commission)
        : "",
    );
    setCommissionIntent(draft.manual_commission ? "amount" : null);
    setCommissionTouched(Boolean(draft.manual_commission));
    setCommissionPending(false);
    setLines(resumedLines);
    setDraftId(draft.id);
    setDraftSavedAt(draft.updated_at);
    setDraftBaseline(
      draftSnapshot({
        farmerId: draft.farmer_id ?? "",
        wholesalerId: draft.wholesaler_id ?? "",
        date: draft.business_date,
        note: draft.note,
        manualCommission: draft.manual_commission,
        commissionPercent: draft.manual_commission
          ? commissionPercentFromAmount(draft.total, draft.manual_commission)
          : "",
        commissionAmount: draft.manual_commission
          ? normalizeCommissionAmount(draft.manual_commission)
          : "",
        commissionPending: false,
        lines: resumedLines.map((line) => ({
          itemId: line.itemId,
          unitId: line.unitId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          manualPrice: line.manualPrice,
        })),
      }),
    );
    const stale: string[] = [];
    if (draft.farmer_id && (!draft.farmer_active || draft.farmer_merged)) {
      stale.push(fill(t.draftInactive, { name: draft.farmer_name ?? t.farmer }));
    }
    if (draft.wholesaler_id && (!draft.wholesaler_active || draft.wholesaler_merged)) {
      stale.push(fill(t.draftInactive, { name: draft.wholesaler_name ?? t.wholesaler }));
    }
    for (const line of draft.lines) {
      if (line.item_id && !line.item_active) {
        stale.push(fill(t.draftItemInactive, { name: line.item_name ?? t.item }));
      }
      if (line.unit_id && !line.unit_active) {
        stale.push(fill(t.draftItemInactive, { name: line.unit_name ?? t.unit }));
      }
    }
    setDraftStaleWarning(
      stale.length ? fill(t.draftStaleWarning, { details: stale.join("; ") }) : "",
    );
    setPreview(null);
    setPreviewError("");
    setServerField(undefined);
    validation.reset();
    onResumeDraftDate?.(draft.business_date);
    setDraftsOpen(false);
    setPendingResume(null);
    notify(t.draftResumed, false, undefined, { kind: "info", actionResult: false });
    focusField(!draft.farmer_id ? "farmer" : !draft.wholesaler_id ? "wholesaler" : `quantity-${resumedLines[0]?.id ?? ""}`);
  }

  function requestResumeDraft(draft: SaleDraft) {
    if (formDirty && draft.id !== draftId) {
      setPendingResume(draft);
      return;
    }
    resumeDraft(draft);
  }

  async function discardDraft(draft: SaleDraft) {
    try {
      await api.deleteSaleDraft(draft.id);
      if (draft.id === draftId) {
        setDraftId(null);
        setDraftSavedAt("");
        setDraftBaseline("");
      }
      setDiscardDraftTarget(null);
      await refreshDrafts();
      notify(t.draftDiscarded);
    } catch (error) {
      notify(errorText(error, t), true);
    }
  }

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
    // Inputs changed: an old preview error must not stay on screen
    // beside the corrected values while the new preview loads.
    setPreviewError("");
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
  }, [farmerId, wholesalerId, lines, date, note, editing, manualCommission, manualReason, t, refreshKey]);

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
    const farmerBalanceBeforeSale =
      farmers.find((party) => party.id === farmerId)?.balance ?? "0.00";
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
      if (editing) {
        notify(`${t.changesSaved}: ${sale.farmer_name} · ${formatMoney(sale.total)}`);
      } else {
        const context: PostSalePaymentContext = { sale, farmerBalanceBeforeSale };
        notify(
          `${t.saleSaved}: ${sale.farmer_name} · ${t.farmerNet} ${formatMoney(sale.farmer_net_total ?? sale.total)}`,
          false,
          [
            {
              label: t.payFarmerNow,
              run: () => setPostSalePayment({ mode: "pay", context }),
            },
            {
              label: t.addAdvancePayment,
              run: () => setPostSalePayment({ mode: "advance", context }),
            },
          ],
        );
      }
      if (!editing && draftId) {
        try {
          await api.deleteSaleDraft(draftId);
        } catch (error) {
          notify(errorText(error, t), true, undefined, { actionResult: false });
        }
        setDraftId(null);
        setDraftSavedAt("");
        setDraftBaseline("");
        setDraftStaleWarning("");
        void refreshDrafts();
      }
      const kept = newLine({
        itemId: lines[0]?.itemId ?? "",
        unitId: lines[0]?.unitId ?? "",
      });
      setLines([kept]);
      setNote("");
      setManualCommission("");
      setManualReason("");
      setCommissionIntent(null);
      setCommissionTouched(false);
      setCommissionPending(false);
      setCommissionPercent(
        arotSettings?.commission_enabled && arotSettings.commission_basis === "percent"
          ? arotSettings.commission_rate
          : arotSettings?.commission_enabled
            ? ""
            : "0",
      );
      setCommissionAmount("0.00");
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
        commissionPending ||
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
        <div
          className="inline-commission"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              (event.target as HTMLElement).closest('[data-field="commissionPercent"], [data-field="commissionAmount"]')
            ) {
              event.preventDefault();
              event.currentTarget
                .querySelector<HTMLButtonElement>("[data-add-commission]")
                ?.click();
            }
          }}
        >
          <TextField
            label={t.commissionPercent}
            field="commissionPercent"
            numeric="quantity"
            error={fieldError("commissionPercent")}
            value={commissionPercent}
            onBlur={() => validation.touch("commissionPercent")}
            onChange={changeCommissionPercent}
          />
          <TextField
            label={t.commissionAmount}
            field="commissionAmount"
            numeric="money"
            error={fieldError("commissionAmount")}
            value={commissionAmount}
            onBlur={() => validation.touch("commissionAmount")}
            onChange={changeCommissionAmount}
          />
          <ActionButton
            type="button"
            className="ghost inline-commission-add"
            data-add-commission="true"
            onClick={addCommission}
          >
            {t.addCommission}
          </ActionButton>
          <p className="hint inline-commission-hint" role="status">
            {commissionPending
              ? t.commissionSummaryAfterAdd
              : manualCommission.trim()
                ? fill(t.commissionApplied, {
                    amount: formatMoney(manualCommission),
                    percent: formatQuantity(commissionPercent || "0"),
                  })
                : arotSettings && !arotSettings.commission_enabled
                  ? t.commissionSettingsOff
                  : arotSettings?.commission_basis === "per_kg"
                    ? fill(t.commissionSettingsPerKg, {
                        rate: formatMoney(arotSettings.commission_rate),
                      })
                    : arotSettings?.commission_basis === "percent"
                      ? fill(t.commissionSettingsPercent, {
                          rate: formatQuantity(arotSettings.commission_rate),
                        })
                      : t.commissionEquivalent}
            {manualReason ? ` · ${manualReason}` : ""}
          </p>
          {manualCommission.trim() && (
            <button type="button" className="ghost inline-commission-clear" onClick={useSettingsCommission}>
              {t.commissionUseSettings}
            </button>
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
        {!editing && draftStaleWarning && (
          <p className="draft-stale-warning" role="alert">{draftStaleWarning}</p>
        )}
        {!editing && draftId && draftSavedAt && (
          <p className="sale-draft-indicator" role="status">
            {fill(t.draftSavedAt, { time: formatDisplayDateTime(draftSavedAt, locale, dateFormat, timeFormat) })}
            {formDirty ? ` · ${t.unsavedChanges}` : ""}
          </p>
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
              <ActionButton
                type="button"
                className="danger-solid"
                onClick={() => { setConfirmDiscard(false); onCancelEdit(); }}
              >
                {t.discard}
              </ActionButton>
            </span>
          ) : editing ? (
            <ActionButton className="primary" disabled={saving} type="submit">
              {t.saveChanges}
            </ActionButton>
          ) : (
            <span className="sale-actions">
              <button type="button" className="ghost" onClick={cancelSaleEntry}>
                {t.cancelSaleEntry}
              </button>
              <button
                type="button"
                className="ghost"
                aria-haspopup="dialog"
                onClick={() => { setDraftsOpen(true); void refreshDrafts(); }}
              >
                {t.drafts} ({formatCount(drafts.length)})
              </button>
              <ActionButton
                type="button"
                className="ghost"
                disabled={savingDraft || saving}
                onClick={() => void saveDraft()}
              >
                {t.saveDraft}
              </ActionButton>
              <ActionButton className="primary" disabled={saving} type="submit">
                {t.saveSale}
              </ActionButton>
            </span>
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
                <ActionButton type="submit" className="primary">{addKind === "item" ? t.addItem : t.addUnit}</ActionButton>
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
      {draftsOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setDraftsOpen(false);
          }}
        >
          <div
            ref={draftsPanelRef}
            tabIndex={-1}
            className="modal-panel draft-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t.draftListTitle}
          >
            <div className="draft-dialog-head">
              <div>
                <h3>{t.draftListTitle} ({formatCount(drafts.length)})</h3>
                <p>{t.draftListHelp}</p>
              </div>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                title={t.cancel}
                onClick={() => setDraftsOpen(false)}
              >
                <XIcon />
              </button>
            </div>
            <div className="draft-list">
              {drafts.length === 0 ? (
                <p className="hint">{t.noDrafts}</p>
              ) : drafts.map((draft) => {
                const itemsText = draft.lines
                  .map((line) => [line.item_name, line.quantity, line.unit_name].filter(Boolean).join(" "))
                  .filter(Boolean)
                  .join("; ");
                return (
                  <article className="draft-row" key={draft.id}>
                    <div className="draft-row-main">
                      <span className="draft-row-parties">
                        {draft.farmer_name ?? t.draftFarmerMissing}
                        {draft.farmer_code ? ` (${draft.farmer_code})` : ""}
                        {" → "}
                        {draft.wholesaler_name ?? t.draftWholesalerMissing}
                        {draft.wholesaler_code ? ` (${draft.wholesaler_code})` : ""}
                      </span>
                      <span className="draft-row-items">{itemsText || t.draftItemsMissing}</span>
                      <span className="draft-row-meta">
                        {fill(t.draftSaleDate, { date: formatDisplayDate(draft.business_date, locale, dateFormat) })}
                        {" · "}
                        {fill(t.draftSavedTime, { time: formatDisplayDateTime(draft.updated_at, locale, dateFormat, timeFormat) })}
                      </span>
                    </div>
                    <div className="draft-row-side">
                      <span className="draft-row-total">{formatMoney(draft.total)}</span>
                      <span className="draft-row-actions">
                        <button type="button" className="ghost" onClick={() => setDiscardDraftTarget(draft)}>
                          {t.discardDraft}
                        </button>
                        <ActionButton feedback={false} type="button" className="primary" onClick={() => requestResumeDraft(draft)}>
                          {t.resumeDraft}
                        </ActionButton>
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {pendingResume && (
        <div className="modal-backdrop confirm-backdrop" role="presentation">
          <div
            ref={pendingResumePanelRef}
            tabIndex={-1}
            className="modal-panel confirm-panel"
            role="alertdialog"
            aria-modal="true"
            aria-label={t.resumeDraftTitle}
          >
            <h3>{t.resumeDraftTitle}</h3>
            <p>{t.resumeDraftBody}</p>
            <div className="action-row dialog-actions">
              <button type="button" className="ghost" autoFocus onClick={() => setPendingResume(null)}>
                {t.cancel}
              </button>
              <ActionButton
                type="button"
                className="ghost"
                onClick={() => {
                  const draft = pendingResume;
                  setPendingResume(null);
                  resumeDraft(draft);
                }}
              >
                {t.discardCurrentAndResume}
              </ActionButton>
              <ActionButton
                type="button"
                className="primary"
                onClick={() => void (async () => {
                  const draft = pendingResume;
                  if (await saveDraft()) resumeDraft(draft);
                })()}
              >
                {t.saveCurrentAndResume}
              </ActionButton>
            </div>
          </div>
        </div>
      )}
      {confirmCancelSale && (
        <ConfirmDialog
          t={t}
          title={draftId ? t.discardDraftChangesTitle : t.discardUnsavedSaleTitle}
          body={draftId ? t.discardDraftChangesBody : t.discardUnsavedSaleBody}
          confirmLabel={draftId ? t.discardChangesAction : t.discard}
          onCancel={() => setConfirmCancelSale(false)}
          onConfirm={() => {
            setConfirmCancelSale(false);
            clearSaleForm();
            reportActionResult("success");
          }}
        />
      )}
      {discardDraftTarget && (
        <ConfirmDialog
          t={t}
          title={t.discardDraftTitle}
          body={fill(t.discardDraftBody, {
            farmer: discardDraftTarget.farmer_name ?? t.draftFarmerMissing,
            wholesaler: discardDraftTarget.wholesaler_name ?? t.draftWholesalerMissing,
            total: formatMoney(discardDraftTarget.total),
            time: formatDisplayDateTime(discardDraftTarget.updated_at, locale, dateFormat, timeFormat),
          })}
          confirmLabel={t.discardDraft}
          onCancel={() => setDiscardDraftTarget(null)}
          onConfirm={() => void discardDraft(discardDraftTarget)}
        />
      )}
      {postSalePayment && (
        <PostSalePaymentDialog
          key={`${postSalePayment.mode}-${postSalePayment.context.sale.id}`}
          t={t}
          locale={locale}
          dateFormat={dateFormat}
          mode={postSalePayment.mode}
          context={postSalePayment.context}
          farmers={farmers}
          onClose={() => setPostSalePayment(null)}
          onSaved={onSaved}
          notify={notify}
        />
      )}
      {editReasonOpen && editing && (
        <ReasonDialog
          t={t}
          title={`${t.editSale}: ${editing.farmer_name} · ${formatMoney(editing.total)}`}
          reasonLabel={t.editReason}
          busy={saving}
          onCancel={() => setEditReasonOpen(false)}
          onConfirm={({ reason }) => void save(reason)}
        />
      )}
    </>
  );
}
