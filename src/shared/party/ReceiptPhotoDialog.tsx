import { useEffect, useState } from "react";
import { api } from "../api/client";
import { errorText, type MessageKey } from "../i18n/messages";
import { PhotoChooserDialog } from "./PhotoChooserDialog";
import { WirelessPhotoDialog } from "./WirelessPhotoDialog";

interface Props {
  t: Record<MessageKey, string>;
  kind: "receipt_sale" | "receipt_payment" | "operator_entry" | "khajna_payout";
  targetId: string;
  notify: (message: string, error?: boolean) => void;
  onClose: () => void;
}

/** Receipt photo for a sale or payment: view the existing photo, then
 * replace it from this device or the Wi-Fi phone camera, or remove it
 * with confirmation. Stored optimized locally, never cloud-synced. */
export function ReceiptPhotoDialog({ t, kind, targetId, notify, onClose }: Props) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [wirelessOpen, setWirelessOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getReceiptPhoto(kind, targetId)
      .then((photo) => {
        if (cancelled) return;
        setPreviewUrl(photo ? photo.data_url : null);
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [kind, targetId]);

  const pickFromDevice = () => {
    void (async () => {
      setBusy(true);
      try {
        const path = await api.pickPartyPhotoFile();
        if (!path) return;
        await api.setReceiptPhoto(kind, targetId, path);
        notify(t.receiptPhotoSaved);
        onClose();
      } catch (error) {
        notify(errorText(error, t), true);
      } finally {
        setBusy(false);
      }
    })();
  };

  const remove = () => {
    void (async () => {
      setBusy(true);
      try {
        await api.removeReceiptPhoto(kind, targetId);
        notify(t.receiptPhotoRemoved);
        onClose();
      } catch (error) {
        notify(errorText(error, t), true);
      } finally {
        setBusy(false);
      }
    })();
  };

  if (wirelessOpen) {
    return (
      <WirelessPhotoDialog
        t={t}
        kind={kind}
        targetId={targetId}
        notify={notify}
        onClose={onClose}
        onAccepted={() => notify(t.receiptPhotoSaved)}
      />
    );
  }

  return (
    <PhotoChooserDialog
      t={t}
      title={t.receiptPhoto}
      previewUrl={previewUrl}
      hasExisting={loaded && previewUrl !== null}
      busy={busy || !loaded}
      onDevice={pickFromDevice}
      onWireless={() => setWirelessOpen(true)}
      onRemove={remove}
      removeTitle={t.removeReceiptPhoto}
      removeBody={t.removeReceiptPhotoBody}
      onClose={onClose}
    />
  );
}
