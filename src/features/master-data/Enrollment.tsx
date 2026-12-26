import { useEffect, useState } from "react";
import {
  api,
  isDesktop,
  type DuplicateCandidate,
  type DuplicateCheck,
  type Party,
  type PartyKind,
} from "../../shared/api/client";
import { formatMoney, todayIso, type MessageKey } from "../../shared/i18n/messages";
import { Checkbox } from "../../shared/ui/Checkbox";
import { AlertIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  kind: PartyKind;
  onEnrolled: (party: Party) => Promise<void> | void;
  notify: (message: string, error?: boolean) => void;
  autoFocus?: boolean;
}

export function Enrollment({ t, kind, onEnrolled, notify, autoFocus }: Props) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [check, setCheck] = useState<DuplicateCheck | null>(null);
  const [differentPerson, setDifferentPerson] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDifferentPerson(false);
    if (!isDesktop() || name.trim().length < 2) {
      setCheck(null);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .checkPartyDuplicates(kind, name, phone, address)
        .then(setCheck)
        .catch(() => setCheck(null));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [kind, name, phone, address]);

  const exact = check?.exact ?? [];
  const warnings = check?.warnings ?? [];
  const blocked = exact.length > 0 || (warnings.length > 0 && !differentPerson);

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
        todayIso(),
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
      notify(String(error), true);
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
            {t.balance}: {formatMoney(party.balance)}
            {candidate.last_activity ? ` · ${t.lastActivity}: ${candidate.last_activity}` : ""}
          </small>
        </span>
        {party.active ? (
          <button
            type="button"
            className="ghost compact-action"
            onClick={() => void onEnrolled(party)}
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
                  notify(String(error), true);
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
      </label>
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
