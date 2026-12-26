import { useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type DuplicateCandidate,
  type DuplicateCheck,
  type Party,
  type PartyKind,
} from "../../shared/api/client";
import { errorText, type Locale, type MessageKey } from "../../shared/i18n/messages";
import { formatDisplayDate, type DateFormatPreference } from "../../shared/date/dateFormat";
import { partyBalanceLabel } from "../../shared/party/partyBalance";
import { Checkbox } from "../../shared/ui/Checkbox";
import { AlertIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  locale?: Locale;
  dateFormat?: DateFormatPreference | undefined;
  kind: PartyKind;
  date: string;
  onEnrolled: (party: Party) => Promise<void> | void;
  notify: (message: string, error?: boolean) => void;
  autoFocus?: boolean;
}

export function Enrollment({ t, locale = "en", dateFormat, kind, date, onEnrolled, notify, autoFocus }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [check, setCheck] = useState<DuplicateCheck | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [differentPerson, setDifferentPerson] = useState(false);
  const [saving, setSaving] = useState(false);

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
  const blocked =
    exact.length > 0 || (warnings.length > 0 && !differentPerson) || checkFailed;

  async function enroll(addAnother: boolean) {
    if (saving || blocked || !name.trim()) return;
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
      notify(`${t.enrolledAs} ${party.code} ${party.name}`);
      setName("");
      setPhone("");
      setAddress("");
      setOpeningBalance("");
      setCheck(null);
      setDifferentPerson(false);
      await onEnrolled(party);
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
            {party.phone ? ` · ${party.phone}` : ""}
            {party.address ? ` · ${party.address}` : ""}
          </small>
          <br />
          <small>
            {partyBalanceLabel(t, party.kind, party.balance)}
            {candidate.last_activity ? ` · ${t.lastActivity}: ${formatDisplayDate(candidate.last_activity, locale, dateFormat)}` : ""}
          </small>
        </span>
        {party.active ? (
          <button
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
          </button>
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
      onSubmit={(event) => {
        event.preventDefault();
        void enroll(false);
      }}
    >
      <label>
        {t.name}
        <input
          required
          autoFocus={autoFocus}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label>
        {t.phone}
        <input
          inputMode="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </label>
      <label>
        {t.villageAddress}
        <input value={address} onChange={(event) => setAddress(event.target.value)} />
      </label>
      <label>
        {t.openingBalanceOptional}
        <input
          inputMode="decimal"
          value={openingBalance}
          onChange={(event) => setOpeningBalance(event.target.value)}
        />
        <small className="field-help">{t.openingBalanceHelp}</small>
      </label>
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
            onChange={setDifferentPerson}
          />
        </div>
      )}
      <div className="enroll-actions">
        <button className="primary" type="submit" disabled={saving || blocked}>
          {kind === "farmer" ? t.enrollFarmer : t.enrollWholesaler}
        </button>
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
