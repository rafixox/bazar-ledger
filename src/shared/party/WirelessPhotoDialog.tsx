import { useCallback, useEffect, useState } from "react";
import { api } from "../api/client";
import type { MessageKey } from "../i18n/messages";
import { useModalFocus } from "../ui/useModalFocus";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { ActionButton } from "../ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  kind: "party" | "receipt_sale" | "receipt_payment" | "operator_entry" | "khajna_payout";
  targetId: string;
  onAccepted: () => void;
  onClose: () => void;
  notify: (message: string, error?: boolean) => void;
}

/** QR dialog for the temporary phone photo page. The server runs only
 * while this dialog is open. */
export function WirelessPhotoDialog({ t, kind, targetId, onAccepted, onClose, notify }: Props) {
  const [url, setUrl] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [state, setState] = useState<"starting" | "waiting" | "connected" | "received" | "expired" | "disconnected">("starting");
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const close = useCallback(() => {
    void api.stopWirelessPhoto().catch(() => undefined);
    onClose();
  }, [onClose]);
  const panelRef = useModalFocus<HTMLDivElement>(close);

  const start = useCallback(async () => {
    setState("starting");
    setPreview(null);
    try {
      const result = await api.startWirelessPhoto(kind, targetId);
      setUrl(result.url);
      setQrSvg(result.qr_svg);
      setState("waiting");
    } catch {
      notify(t.wirelessExpired, true);
      onClose();
    }
  }, [kind, targetId, notify, onClose, t]);

  useEffect(() => {
    void start();
    return () => {
      void api.stopWirelessPhoto().catch(() => undefined);
    };
    // Start once when the dialog opens.
  }, []);

  useEffect(() => {
    if (state !== "waiting" && state !== "connected" && state !== "received") return;
    const timer = window.setInterval(() => {
      void api
        .wirelessPhotoStatus()
        .then((status) => {
          if (status.state === "disconnected") {
            setPreview(null);
            setState("disconnected");
          } else if (status.state === "received") {
            setPreview(status.preview_data_url);
            setState("received");
          } else if (status.state === "connected" && state === "waiting") {
            setState("connected");
          } else if (status.state === "expired" || status.state === "stopped") {
            setState("expired");
          }
        })
        .catch(() => undefined);
    }, 1200);
    return () => window.clearInterval(timer);
  }, [state]);

  const accept = async () => {
    setBusy(true);
    try {
      await api.acceptWirelessPhoto();
      onAccepted();
      onClose();
    } catch {
      notify(t.wirelessExpired, true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    {confirmDiscard && (
      <ConfirmDialog
        t={t}
        title={t.discardPhoto}
        body={t.discardPhotoBody}
        confirmLabel={t.discardPhoto}
        busy={busy}
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          close();
        }}
      />
    )}
    <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <div ref={panelRef} className="modal-panel wireless-panel" role="dialog" aria-modal="true" aria-label={t.wirelessTitle} tabIndex={-1}>
        <h3>{t.wirelessTitle}</h3>
        {state === "received" && preview ? (
          <>
            <img className="wireless-preview" src={preview} alt="" />
            <p>{t.wirelessReceived}</p>
            <div className="dialog-actions">
              <button type="button" className="ghost" disabled={busy} onClick={() => void start()}>
                {t.wirelessRetake}
              </button>
              <button type="button" className="ghost danger" disabled={busy} onClick={() => setConfirmDiscard(true)}>
                {t.discardPhoto}
              </button>
              <ActionButton type="button" className="primary" disabled={busy} onClick={() => void accept()}>
                {t.wirelessAccept}
              </ActionButton>
            </div>
          </>
        ) : state === "expired" || state === "disconnected" ? (
          <>
            <p role="status">{state === "disconnected" ? t.wirelessPhoneDisconnected : t.wirelessExpired}</p>
            <div className="dialog-actions">
              <button type="button" className="ghost" onClick={close}>{t.cancel}</button>
              <ActionButton type="button" className="primary" onClick={() => void start()}>{t.wirelessStartAgain}</ActionButton>
            </div>
          </>
        ) : (
          <>
            <p>{t.wirelessHint}</p>
            {qrSvg && (
              <div
                className="wireless-qr"
                role="img"
                aria-label={url}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            )}
            <p className="wireless-waiting" role="status">{state === "connected" ? t.wirelessConnected : t.wirelessWaiting}</p>
            <small className="hint">{t.wirelessAddress} {url}</small>
            <small className="hint">{t.wirelessFirewall}</small>
            <div className="dialog-actions">
              <button type="button" className="ghost" onClick={close}>{t.cancel}</button>
            </div>
          </>
        )}
      </div>
    </div>
    </>
  );
}
