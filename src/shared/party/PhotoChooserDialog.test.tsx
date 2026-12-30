// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
import { PhotoChooserDialog } from "./PhotoChooserDialog";
import { ReceiptPhotoDialog } from "./ReceiptPhotoDialog";

const getReceiptPhoto = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const pickPartyPhotoFile = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const setReceiptPhoto = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const removeReceiptPhoto = vi.fn<(...args: unknown[]) => Promise<unknown>>();

vi.mock("../api/client", () => ({
  api: {
    getReceiptPhoto: (...args: unknown[]) => getReceiptPhoto(...args),
    pickPartyPhotoFile: (...args: unknown[]) => pickPartyPhotoFile(...args),
    setReceiptPhoto: (...args: unknown[]) => setReceiptPhoto(...args),
    removeReceiptPhoto: (...args: unknown[]) => removeReceiptPhoto(...args),
    startWirelessPhoto: vi.fn(async () => ({ url: "http://192.168.1.2:1/p/x", qr_svg: "<svg></svg>", expires_in_seconds: 300 })),
    wirelessPhotoStatus: vi.fn(async () => ({ state: "waiting", preview_data_url: null })),
    stopWirelessPhoto: vi.fn(async () => undefined),
    acceptWirelessPhoto: vi.fn(async () => undefined),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("PhotoChooserDialog", () => {
  it("offers device and Wi-Fi options in English and Bangla, Escape closes", async () => {
    const user = userEvent.setup();
    const onDevice = vi.fn();
    const onWireless = vi.fn();
    const onClose = vi.fn();
    const en = messages("en");
    render(
      <PhotoChooserDialog
        t={en}
        title={en.receiptPhoto}
        hasExisting={false}
        onDevice={onDevice}
        onWireless={onWireless}
        onClose={onClose}
      />,
    );
    await user.click(screen.getByRole("button", { name: new RegExp(en.photoFromDevice) }));
    expect(onDevice).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: new RegExp(en.photoWifiCamera) }));
    expect(onWireless).toHaveBeenCalledTimes(1);
    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();

    const bn = messages("bn");
    render(
      <PhotoChooserDialog
        t={bn}
        title={bn.receiptPhoto}
        hasExisting={false}
        onDevice={vi.fn()}
        onWireless={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: new RegExp(bn.photoFromDevice) })).toBeTruthy();
    expect(screen.getByRole("button", { name: new RegExp(bn.photoWifiCamera) })).toBeTruthy();
  });

  it("shows existing preview and confirms before remove", async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const t = messages("en");
    render(
      <PhotoChooserDialog
        t={t}
        title={t.receiptPhoto}
        previewUrl="data:image/jpeg;base64,AAAA"
        hasExisting
        onDevice={vi.fn()}
        onWireless={vi.fn()}
        onRemove={onRemove}
        removeTitle={t.removeReceiptPhoto}
        removeBody={t.removeReceiptPhotoBody}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByRole("img", { name: t.receiptPhoto })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: t.removeReceiptPhoto }));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByText(t.removeReceiptPhotoBody)).toBeTruthy();
    const buttons = screen.getAllByRole("button", { name: t.removeReceiptPhoto });
    await user.click(buttons[buttons.length - 1] as HTMLElement);
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
});

describe("ReceiptPhotoDialog", () => {
  it("saves a device file through the receipt pipeline", async () => {
    const user = userEvent.setup();
    const t = messages("en");
    const notify = vi.fn();
    const onClose = vi.fn();
    getReceiptPhoto.mockResolvedValue(null);
    pickPartyPhotoFile.mockResolvedValue("/tmp/receipt.jpg");
    setReceiptPhoto.mockResolvedValue(undefined);
    render(
      <ReceiptPhotoDialog t={t} kind="receipt_sale" targetId="sale-1" notify={notify} onClose={onClose} />,
    );
    const device = await screen.findByRole("button", { name: new RegExp(t.photoFromDevice) });
    await user.click(device);
    expect(setReceiptPhoto).toHaveBeenCalledWith("receipt_sale", "sale-1", "/tmp/receipt.jpg");
    expect(notify).toHaveBeenCalledWith(t.receiptPhotoSaved);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
