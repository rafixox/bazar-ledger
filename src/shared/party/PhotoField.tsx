import type { MessageKey } from "../i18n/messages";
import { PartyAvatar } from "./PartyAvatar";

interface Props {
  t: Record<MessageKey, string>;
  partyId: string;
  name: string;
  hasPhoto: boolean;
  pending: boolean;
  error?: string | undefined;
  busy?: boolean;
  onPick: () => void;
  onWireless?: () => void;
  onRemove: () => void;
}

/** Add / change / remove party photo with preview or initials. */
export function PhotoField({
  t,
  partyId,
  name,
  hasPhoto,
  pending,
  error,
  busy = false,
  onPick,
  onWireless,
  onRemove,
}: Props) {
  return (
    <div className={error ? "field field-invalid" : "field"} data-field="photo">
      <span className="field-label">{t.photo}</span>
      <div className="photo-field">
        <PartyAvatar partyId={partyId} name={name || "?"} hasPhoto={hasPhoto} size={52} />
        <div className="photo-field-actions">
          <div className="action-row">
            <button type="button" className="ghost" disabled={busy} onClick={onPick}>
              {hasPhoto || pending ? t.changePhoto : t.addPhoto}
            </button>
            {onWireless && (
              <button type="button" className="ghost" disabled={busy} onClick={onWireless}>
                {t.wirelessPhoto}
              </button>
            )}
            {(hasPhoto || pending) && (
              <button
                type="button"
                className="ghost danger"
                disabled={busy}
                onClick={onRemove}
              >
                {t.removePhoto}
              </button>
            )}
          </div>
          <small className="hint">{pending ? t.photoChosen : t.photoHint}</small>
        </div>
      </div>
      {error && (
        <span className="field-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
