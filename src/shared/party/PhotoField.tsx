import { useState } from "react";
import type { MessageKey } from "../i18n/messages";
import { fill } from "../ui/ConfirmDialog";
import { PhotoChooserDialog } from "./PhotoChooserDialog";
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
  const [chooserOpen, setChooserOpen] = useState(false);
  return (
    <>
    {chooserOpen && (
      <PhotoChooserDialog
        t={t}
        title={hasPhoto || pending ? t.changePhoto : t.addPhoto}
        previewNode={<PartyAvatar partyId={partyId} name={name || "?"} hasPhoto={hasPhoto} size={96} />}
        hasExisting={hasPhoto || pending}
        busy={busy}
        wirelessDisabledHint={onWireless ? undefined : t.photoWifiAfterSave}
        onDevice={() => {
          setChooserOpen(false);
          onPick();
        }}
        onWireless={
          onWireless
            ? () => {
                setChooserOpen(false);
                onWireless();
              }
            : undefined
        }
        onRemove={() => {
          setChooserOpen(false);
          onRemove();
        }}
        removeTitle={t.removePhoto}
        removeBody={fill(t.removePhotoBody, { name: name || "?" })}
        onClose={() => setChooserOpen(false)}
      />
    )}
    <div className={error ? "field field-invalid" : "field"} data-field="photo">
      <span className="field-label">{t.photo}</span>
      <div className="photo-field">
        <PartyAvatar partyId={partyId} name={name || "?"} hasPhoto={hasPhoto} size={52} />
        <div className="photo-field-actions">
          <div className="action-row">
            <button type="button" className="ghost" disabled={busy} onClick={() => setChooserOpen(true)}>
              {hasPhoto || pending ? t.changePhoto : t.addPhoto}
            </button>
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
    </>
  );
}
