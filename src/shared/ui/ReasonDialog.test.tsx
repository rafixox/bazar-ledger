// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
import { ReasonDialog } from "./ReasonDialog";

afterEach(() => {
  cleanup();
});

describe("ReasonDialog", () => {
  it("cancel and Escape abort without confirming", () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ReasonDialog
        t={messages("en")}
        title="Void sale"
        reasonLabel="Reason for voiding"
        busy={false}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getAllByRole("button", { name: "Cancel" })[1]!);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("requires a non-empty reason", () => {
    const onConfirm = vi.fn();
    render(
      <ReasonDialog
        t={messages("en")}
        title="Edit sale"
        reasonLabel="Reason for edit"
        busy={false}
        onCancel={vi.fn()}
        onConfirm={onConfirm}
      />,
    );
    const confirm = screen.getByRole("button", {
      name: "Confirm",
    }) as HTMLButtonElement;
    // Save stays enabled so pressing it explains the problem in-field.
    expect(confirm.disabled).toBe(false);
    fireEvent.click(confirm);
    expect(screen.getByText("Write the reason")).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Reason for edit/), {
      target: { value: "wrong quantity" },
    });
    expect(screen.queryByText("Write the reason")).toBeNull();
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith({
      reason: "wrong quantity",
      amount: "",
      reference: "",
    });
  });
});
