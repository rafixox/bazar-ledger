// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
import { WirelessPhotoDialog } from "./WirelessPhotoDialog";

const startWirelessPhoto = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const wirelessPhotoStatus = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const stopWirelessPhoto = vi.fn(async () => undefined);

vi.mock("../api/client", () => ({
  api: {
    startWirelessPhoto: (...args: unknown[]) => startWirelessPhoto(...args),
    wirelessPhotoStatus: (...args: unknown[]) => wirelessPhotoStatus(...args),
    stopWirelessPhoto: () => stopWirelessPhoto(),
    acceptWirelessPhoto: vi.fn(async () => undefined),
  },
}));

const t = messages("en");

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  startWirelessPhoto.mockReset();
  wirelessPhotoStatus.mockReset();
  stopWirelessPhoto.mockClear();
  startWirelessPhoto.mockResolvedValue({ url: "http://192.168.1.2:1234/p/token", qr_svg: "<svg></svg>", expires_in_seconds: 300 });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WirelessPhotoDialog", () => {
  it("shows phone disconnected and can start again with a new code", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    wirelessPhotoStatus.mockResolvedValue({ state: "disconnected", preview_data_url: null });
    render(
      <WirelessPhotoDialog t={t} kind="party" targetId="farmer-1" notify={vi.fn(async () => undefined)} onClose={vi.fn(async () => undefined)} onAccepted={vi.fn(async () => undefined)} />,
    );
    expect(await screen.findByText(t.wirelessWaiting)).toBeTruthy();
    await vi.advanceTimersByTimeAsync(1300);
    expect(await screen.findByText(t.wirelessPhoneDisconnected)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: t.wirelessStartAgain }));
    expect(startWirelessPhoto).toHaveBeenCalledTimes(2);
  });
});
