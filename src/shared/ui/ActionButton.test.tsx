// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionButton, reportActionResult } from "./ActionButton";
import { SnackbarStack } from "./Snackbar";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ActionButton feedback", () => {
  it("shows check Done on success, then returns the exact label", () => {
    vi.useFakeTimers();
    render(<ActionButton className="primary">Save sale</ActionButton>);
    fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
    act(() => reportActionResult("success"));
    const button = screen.getByRole("button", { name: "Done" });
    expect(button.className).toContain("action-success");
    expect(button.textContent).toContain("✓");
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("button", { name: "Save sale" })).toBeTruthy();
  });

  it("shows Try again with failure tint/shake class, then returns", () => {
    vi.useFakeTimers();
    render(<ActionButton className="primary">Save draft</ActionButton>);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    act(() => reportActionResult("failure"));
    const button = screen.getByRole("button", { name: "Try again" });
    expect(button.className).toContain("action-failure");
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByRole("button", { name: "Save draft" })).toBeTruthy();
  });

  it("keyboard form submit marks the submit button", () => {
    render(
      <form onSubmit={(event) => event.preventDefault()}>
        <ActionButton className="primary" type="submit">Save payment</ActionButton>
      </form>,
    );
    fireEvent.submit(screen.getByRole("button", { name: "Save payment" }).closest("form")!);
    act(() => reportActionResult("success"));
    expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  });
});

describe("SnackbarStack", () => {
  it("stacks success, error, and info with action and close", () => {
    const dismiss = vi.fn();
    const run = vi.fn();
    render(
      <SnackbarStack
        dismissLabel="Dismiss"
        onDismiss={dismiss}
        notices={[
          { id: 1, text: "Sale saved", kind: "success" },
          { id: 2, text: "Commission is too much", kind: "error", action: { label: "Undo", run } },
          { id: 3, text: "Draft resumed", kind: "info" },
        ]}
      />,
    );
    expect(screen.getByText("Sale saved").closest(".snackbar")?.className).toContain("snackbar-success");
    expect(screen.getByRole("alert").textContent).toContain("Commission is too much");
    expect(screen.getByText("Draft resumed").closest(".snackbar")?.className).toContain("snackbar-info");
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(run).toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getAllByRole("button", { name: "Dismiss" })[0]!);
    expect(dismiss).toHaveBeenCalledWith(1);
  });

  it("shows two sale-success actions and runs only the chosen one", () => {
    const dismiss = vi.fn();
    const pay = vi.fn();
    const advance = vi.fn();
    render(
      <SnackbarStack
        dismissLabel="Dismiss"
        onDismiss={dismiss}
        notices={[{
          id: 9,
          text: "Sale saved: Rahim · Farmer net ৳36.00",
          kind: "success",
          action: [
            { label: "Pay farmer now", run: pay },
            { label: "Add advance payment", run: advance },
          ],
        }]}
      />,
    );
    expect(screen.getByText(/Sale saved/).closest(".snackbar")?.className).toContain("snackbar-multi-action");
    fireEvent.click(screen.getByRole("button", { name: "Add advance payment" }));
    expect(advance).toHaveBeenCalledTimes(1);
    expect(pay).not.toHaveBeenCalled();
    expect(dismiss).toHaveBeenCalledWith(9);
  });
});
