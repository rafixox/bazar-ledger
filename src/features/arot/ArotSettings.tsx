import { useEffect, useState } from "react";
import { api, isDesktop, type ArotSettings as ArotSettingsData, type ChargeBasis, type CommissionMode } from "../../shared/api/client";
import { errorText, type MessageKey } from "../../shared/i18n/messages";
import { Checkbox } from "../../shared/ui/Checkbox";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { TextField } from "../../shared/validation/Field";
import { ActionButton, reportActionResult } from "../../shared/ui/ActionButton";

const DEFAULTS: ArotSettingsData = {
  commission_mode: "per_product",
  commission_enabled: false,
  commission_basis: "percent",
  commission_rate: "0",
  khajna_enabled: false,
  khajna_basis: "percent",
  khajna_rate: "0",
  khajna_recipient_name: "",
  khajna_recipient_kind: "samity",
  revision: 1,
};

export function ArotSettings({
  t,
  notify,
  onSaved,
}: {
  t: Record<MessageKey, string>;
  notify: (message: string) => void;
  onSaved?: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<ArotSettingsData>(DEFAULTS);
  const [error, setError] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!isDesktop()) return;
    let live = true;
    void api
      .arotSettings()
      .then((settings) => {
        if (live) setDraft(settings);
      })
      .catch((err) => {
        if (live) setError(errorText(err, t));
      });
    return () => {
      live = false;
    };
    // Load once when the tab opens.
  }, []);

  const recipientError =
    touched && draft.khajna_enabled && Number(draft.khajna_rate || "0") > 0 && !draft.khajna_recipient_name.trim()
      ? t.valRecipientRequired
      : undefined;

  async function save() {
    setTouched(true);
    if (draft.khajna_enabled && Number(draft.khajna_rate || "0") > 0 && !draft.khajna_recipient_name.trim()) {
      reportActionResult("failure");
      requestAnimationFrame(() =>
        document.querySelector<HTMLInputElement>('[data-field="khajnaRecipient"] input')?.focus(),
      );
      return;
    }
    try {
      const saved = await api.updateArotSettings({
        ...draft,
        commission_rate: draft.commission_rate.trim() || "0",
        khajna_rate: draft.khajna_rate.trim() || "0",
        khajna_recipient_name: draft.khajna_recipient_name.trim(),
      });
      setDraft(saved);
      setError("");
      notify(t.arotSaved);
      await onSaved?.();
    } catch (err) {
      reportActionResult("failure");
      setError(errorText(err, t));
    }
  }

  return (
    <div className="arot-settings">
      <p className="hint">{t.arotSettingsHelp}</p>
      <p className="hint">{t.dhaltaOff}</p>
      <div className="settings-two-col">
        <section className="arot-card" aria-label={t.commission}>
          <h3>{t.commission}</h3>
          <Checkbox
            label={t.commissionOn}
            checked={draft.commission_enabled}
            onChange={(checked) => setDraft({ ...draft, commission_enabled: checked })}
          />
          <SearchableSelect
            label={t.commissionCalculation}
            value={draft.commission_mode ?? "per_product"}
            searchable={false}
            options={[
              { value: "per_product", label: t.commissionPerProduct },
              { value: "full_sale", label: t.commissionFullSale },
            ]}
            onChange={(value) =>
              setDraft({ ...draft, commission_mode: value as CommissionMode })
            }
          />
          <p className="hint">
            {(draft.commission_mode ?? "per_product") === "full_sale"
              ? t.commissionFullSaleHelp
              : t.commissionPerProductHelp}
          </p>
          <SearchableSelect
            label={t.commissionBasis}
            value={draft.commission_basis}
            searchable={false}
            options={[
              { value: "percent", label: t.basisPercent },
              { value: "per_kg", label: t.basisPerKg },
            ]}
            onChange={(value) => setDraft({ ...draft, commission_basis: value as ChargeBasis })}
          />
          <TextField
            label={t.commissionRate}
            field="commissionRate"
            numeric="quantity"
            value={draft.commission_rate}
            onChange={(value) => setDraft({ ...draft, commission_rate: value })}
          />
          <p className="hint">
            {t.grossTotal} − {t.commission} = {t.farmerNet}
          </p>
        </section>
        <section className="arot-card" aria-label={t.khajna}>
          <h3>{t.khajna}</h3>
          <Checkbox
            label={t.khajnaOn}
            checked={draft.khajna_enabled}
            onChange={(checked) => setDraft({ ...draft, khajna_enabled: checked })}
          />
          <SearchableSelect
            label={t.khajnaBasis}
            value={draft.khajna_basis}
            searchable={false}
            options={[
              { value: "percent", label: t.basisPercent },
              { value: "per_kg", label: t.basisPerKg },
              { value: "fixed", label: t.basisFixed },
            ]}
            onChange={(value) => setDraft({ ...draft, khajna_basis: value as ChargeBasis })}
          />
          <TextField
            label={t.khajnaRate}
            field="khajnaRate"
            numeric="quantity"
            value={draft.khajna_rate}
            onChange={(value) => setDraft({ ...draft, khajna_rate: value })}
          />
          <TextField
            label={t.khajnaRecipient}
            field="khajnaRecipient"
            value={draft.khajna_recipient_name}
            error={recipientError}
            onChange={(value) => setDraft({ ...draft, khajna_recipient_name: value })}
          />
          <SearchableSelect
            label={t.khajnaRecipientKind}
            value={draft.khajna_recipient_kind}
            searchable={false}
            options={[
              { value: "samity", label: t.recipientSamity },
              { value: "market_committee", label: t.recipientMarketCommittee },
              { value: "ijaradar", label: t.recipientIjaradar },
              { value: "local_authority", label: t.recipientLocalAuthority },
              { value: "other", label: t.recipientOther },
            ]}
            onChange={(value) => setDraft({ ...draft, khajna_recipient_kind: value })}
          />
          <p className="hint">
            {t.grossTotal} + {t.khajna} = {t.wholesalerTotal}. {t.khajnaNotProfit}
          </p>
        </section>
      </div>
      {error && (
        <p className="notice error" role="alert">
          {error}
        </p>
      )}
      <div className="button-row">
        <ActionButton type="button" className="primary" onClick={() => void save()}>
          {t.saveArotRates}
        </ActionButton>
      </div>
    </div>
  );
}
