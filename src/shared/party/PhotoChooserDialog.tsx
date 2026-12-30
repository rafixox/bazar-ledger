import { useState, type ReactNode } from "react";
import type { MessageKey } from "../i18n/messages";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { CameraIcon, ImageIcon, WifiIcon } from "../ui/icons";
import { useModalFocus } from "../ui/useModalFocus";

interface Props {
  t: Record<MessageKey, string>;
  title: string;
  /** Existing photo preview (data URL) shown before replace/remove. */
  previewUrl?: string | null | undefined;
  previewNode?: ReactNode | undefined;
  hasExisting: boolean;
  busy?: boolean | undefined;
  /** When set, the Wi-Fi option is shown disabled with this reason. */
  wirelessDisabledHint?: string | undefined;
  onDevice: () => void;
  onWireless?: (() => void) | undefined;
  onRemove?: (() => void) | undefined;
  removeTitle?: string | undefined;
  removeBody?: string | undefined;
  onClose: () => void;
}

/** Two ways to add a photo, everywhere a photo can be added: select a
 * file from this device, or use the Wi-Fi phone camera. An existing
 * photo is previewed first; choosing either option replaces it, and
 * remove asks for confirmation. */
export function PhotoChooserDialog({
  t,
  title,
  previewUrl,
  previewNode,
  hasExisting,
  busy = false,
  wirelessDisabledHint,
  onDevice,
  onWireless,
  onRemove,
  removeTitle,
  removeBody,
  onClose,
}: Props) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const panelRef = useModalFocus<HTMLDivElement>(onClose, !confirmRemove);
  const wirelessDisabled = !onWireless;
  return (
    <>
      <div
        className="modal-backdrop"
        onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      >
        <div
          ref={panelRef}
          className="modal-panel photo-chooser"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          tabIndex={-1}
        >
          <h3>{title}</h3>
          {hasExisting && (previewUrl || previewNode) && (
            <div className="photo-chooser-preview">
              {previewUrl ? <img src={previewUrl} alt={title} /> : previewNode}
            </div>
          )}
          <div className="photo-chooser-options">
            <button
              type="button"
              className="ghost photo-chooser-option"
              disabled={busy}
              autoFocus
              onClick={onDevice}
            >
              <ImageIcon size={22} />
              <span>
                <strong>{t.photoFromDevice}</strong>
                <small>{t.photoFromDeviceHint}</small>
              </span>
            </button>
            <button
              type="button"
              className="ghost photo-chooser-option"
              disabled={busy || wirelessDisabled}
              onClick={onWireless}
            >
              <WifiIcon size={22} />
              <span>
                <strong>{t.photoWifiCamera}</strong>
                <small>{wirelessDisabled ? (wirelessDisabledHint ?? t.photoWifiHint) : t.photoWifiHint}</small>
              </span>
              <CameraIcon size={16} />
            </button>
          </div>
          <div className="dialog-actions">
            {hasExisting && onRemove && (
              <button
                type="button"
                className="ghost danger"
                disabled={busy}
                onClick={() => setConfirmRemove(true)}
              >
                {removeTitle ?? t.removePhoto}
              </button>
            )}
            <button type="button" className="ghost" disabled={busy} onClick={onClose}>
              {t.cancel}
            </button>
          </div>
        </div>
      </div>
      {confirmRemove && onRemove && (
        <ConfirmDialog
          t={t}
          title={removeTitle ?? t.removePhoto}
          body={removeBody ?? t.removePhoto}
          confirmLabel={removeTitle ?? t.removePhoto}
          busy={busy}
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => {
            setConfirmRemove(false);
            onRemove();
          }}
        />
      )}
    </>
  );
}
