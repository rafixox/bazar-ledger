// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
import { ConfirmDialog } from "./ConfirmDialog";

const t = messages("en");
afterEach(() => cleanup());

describe("ConfirmDialog", () => {
  it("focuses Cancel first, Escape cancels, exact confirm label only", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        t={t}
        title="Delete set price"
        body="Onion / Kilogram for General default: ৳55.00."
        confirmLabel="Delete set price"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByRole("alertdialog", { name: "Delete set price" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: t.cancel }));
    expect(screen.queryByRole("button", { name: "OK" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Yes" })).toBeNull();
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirm runs once", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        t={t}
        title="Stop using"
        body="Rahim Uddin (F-0001) will be stopped."
        confirmLabel="Stop using"
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Stop using" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
