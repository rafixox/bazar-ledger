import { useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type DuplicateCandidate,
  type DuplicateCheck,
  type Party,
  type PartyKind,
} from "../../shared/api/client";
import { errorText, localizeDigits, type Locale, type MessageKey } from "../../shared/i18n/messages";
import { formatDisplayDate, type DateFormatPreference } from "../../shared/date/dateFormat";
import { partyBalanceLabel } from "../../shared/party/partyBalance";
import { PhotoField } from "../../shared/party/PhotoField";
import { clearPartyPhotoCache } from "../../shared/party/PartyAvatar";
import { Checkbox } from "../../shared/ui/Checkbox";
import { TextField } from "../../shared/validation/Field";
import { useValidation } from "../../shared/validation/useValidation";
import {
  maxLength,
  optionalNonNegativeDecimal,
  optionalPhone,
  requiredText,
  type FieldErrors,
} from "../../shared/validation/validation";
import { AlertIcon } from "../../shared/ui/icons";
import { ActionButton } from "../../shared/ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  kind: PartyKind;
  date: string;
  onEnrolled: (party: Party) => Promise<void> | void;
  notify: (message: string, error?: boolean, action?: { label: string; run: () => void }) => void;
  autoFocus?: boolean;
  /** Name typed in a searchable picker, carried into the form. */
  initialName?: string;
}

export function Enrollment({ t, locale = "en", dateFormat, kind, date, onEnrolled, notify, autoFocus, initialName }: Props) {
  const [name, setName] = useState(initialName ?? "");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [check, setCheck] = useState<DuplicateCheck | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [differentPerson, setDifferentPerson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | undefined>(undefined);

  useEffect(() => {
    setDifferentPerson(false);
    if (!isDesktop() || name.trim().length < 2) {
      setCheck(null);
      setCheckFailed(false);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .checkPartyDuplicates(kind, name, phone, address)
        .then((result) => {
          if (!cancelled) {
            setCheck(result);
            setCheckFailed(false);
          }
        })
        .catch(() => {
          if (!cancelled) setCheckFailed(true);
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [kind, name, phone, address]);

  const exact = check?.exact ?? [];
  const warnings = check?.warnings ?? [];
  // Exact duplicates and a failed duplicate check stay blocked with the
  // reason already on screen. Everything else validates in the field:
  // the enroll button stays enabled so pressing it explains the problem.
  const blocked = exact.length > 0 || checkFailed;
  const validation = useValidation(["name", "phone", "address", "opening", "different"]);
  const errors: FieldErrors = {
    name: requiredText(name, "valEnterName"),
    phone: optionalPhone(phone),
    address: maxLength(address, 200, "valTextTooLong"),
    opening: optionalNonNegativeDecimal(openingBalance, "valOpeningAmount"),
    different:
      warnings.length > 0 && !differentPerson ? "valConfirmDifferent" : undefined,
  };
  const fieldError = (field: string) => validation.visible(errors, t, field);

  async function enroll(addAnother: boolean) {
    if (saving || blocked) return;
    if (!validation.attempt(errors)) {
      notify(t.valCheckFields, true);
      return;
    }
    setSaving(true);
    try {
      const party = await api.createParty(
        kind,
        name,
        phone,
        address,
        differentPerson,
        openingBalance,
        date,
      );
      let enrolled = party;
      if (photoPath) {
        try {
          enrolled = await api.setPartyPhoto(party.id, photoPath);
          clearPartyPhotoCache(party.id);
        } catch (error) {
          setPhotoError(errorText(error, t));
          notify(errorText(error, t), true);
        }
      }
      notify(`${t.enrolledAs} ${enrolled.code} ${enrolled.name}`);
      setName("");
      setPhone("");
      setAddress("");
      setOpeningBalance("");
      setPhotoPath(null);
      setCheck(null);
      setDifferentPerson(false);
      validation.reset();
      await onEnrolled(enrolled);
      if (!addAnother) {
        // Caller decides whether to close (quick enroll) or stay (master data).
      }
    } catch (error) {
      notify(errorText(error, t), true);
    } finally {
      setSaving(false);
    }
  }

  function candidateCard(candidate: DuplicateCandidate) {
    const party = candidate.party;
    return (
      <li key={`${candidate.match_type}-${party.id}`} className="duplicate-card">
        <span>
          <strong>
            {party.code} {party.name}
          </strong>{" "}
          <small>
            {party.kind === "farmer" ? t.farmer : t.wholesaler}
            {party.active ? "" : ` · ${t.inactive}`}
            {party.phone ? ` · ${localizeDigits(party.phone)}` : ""}
            {party.address ? ` · ${party.address}` : ""}
          </small>
          <br />
          <small>
            {partyBalanceLabel(t, party.kind, party.balance)}
            {candidate.last_activity ? ` · ${t.lastActivity}: ${formatDisplayDate(candidate.last_activity, locale, dateFormat)}` : ""}
          </small>
        </span>
        {party.active ? (
          <ActionButton feedback={false}
            type="button"
            className="primary compact-action"
            onClick={() => {
              setName("");
              setPhone("");
              setAddress("");
              setOpeningBalance("");
              setCheck(null);
              setDifferentPerson(false);
              void onEnrolled(party);
            }}
          >
            {t.useExisting}
          </ActionButton>
        ) : (
          <button
            type="button"
            className="ghost compact-action"
            onClick={() =>
              void (async () => {
                try {
                  const reactivated = await api.updateParty(party, true);
                  notify(`${t.reactivate}: ${reactivated.code} ${reactivated.name}`);
                  await onEnrolled(reactivated);
                } catch (error) {
                  notify(errorText(error, t), true);
                }
              })()
            }
          >
            {t.reactivate}
          </button>
        )}
      </li>
    );
  }

  return (
    <form
      className="enrollment"
      noValidate
      ref={validation.formRef}
      onSubmit={(event) => {
        event.preventDefault();
        void enroll(false);
      }}
    >
      <TextField
        label={t.name}
        required
        autoFocus={autoFocus && !initialName}
        field="name"
        error={fieldError("name")}
        value={name}
        onBlur={() => validation.touch("name")}
        onChange={setName}
      />
      <PhotoField
        t={t}
        partyId="new-party"
        name={name}
        hasPhoto={false}
        pending={photoPath !== null}
        error={photoError}
        busy={saving}
        onPick={() => {
          void api
            .pickPartyPhotoFile()
            .then((path) => {
              if (path) {
                setPhotoPath(path);
                setPhotoError(undefined);
              }
            })
            .catch((error: unknown) => setPhotoError(errorText(error, t)));
        }}
        onRemove={() => {
          setPhotoPath(null);
          setPhotoError(undefined);
        }}
      />
      <TextField
        label={t.phone}
        inputMode="tel" numeric="phone"
        autoFocus={autoFocus && Boolean(initialName)}
        field="phone"
        error={fieldError("phone")}
        value={phone}
        onBlur={() => validation.touch("phone")}
        onChange={setPhone}
      />
      <TextField
        label={t.villageAddress}
        field="address"
        error={fieldError("address")}
        value={address}
        onBlur={() => validation.touch("address")}
        onChange={setAddress}
      />
      <TextField
        label={t.openingBalanceOptional}
        inputMode="decimal" numeric="money"
        field="opening"
        error={fieldError("opening")}
        help={t.openingBalanceHelp}
        value={openingBalance}
        onBlur={() => validation.touch("opening")}
        onChange={setOpeningBalance}
      />
      {checkFailed && (
        <div className="duplicate-warning" role="alert">
          <strong className="with-icon">
            <AlertIcon size={15} />
            {t.duplicateCheckFailed}
          </strong>
        </div>
      )}
      {exact.length > 0 && (
        <div className="duplicate-warning exact" role="alert">
          <strong className="with-icon"><AlertIcon size={15} />{t.alreadyEnrolled}</strong>
          <ul className="rows">{exact.map((candidate) => candidateCard(candidate))}</ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div className="duplicate-warning" role="alert">
          <strong className="with-icon"><AlertIcon size={15} />{t.possibleDuplicate}</strong>
          <ul className="rows">{warnings.map((candidate) => candidateCard(candidate))}</ul>
          <Checkbox
            label={t.differentPerson}
            checked={differentPerson}
            field="different"
            error={fieldError("different")}
            onChange={setDifferentPerson}
          />
        </div>
      )}
      <div className="enroll-actions">
        <ActionButton className="primary" type="submit" disabled={saving || blocked}>
          {kind === "farmer" ? t.enrollFarmer : t.enrollWholesaler}
        </ActionButton>
        <button
          className="ghost"
          type="button"
          disabled={saving || blocked}
          onClick={() => void enroll(true)}
        >
          {t.enrollAndAddAnother}
        </button>
      </div>
    </form>
  );
}
