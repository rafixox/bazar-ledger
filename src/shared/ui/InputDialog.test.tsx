// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
import { InputDialog } from "./InputDialog";

const t = messages("en");
const bn = messages("bn");
afterEach(() => cleanup());

describe("InputDialog", () => {
  it("names action and party, exact primary beside Cancel, Escape cancels and focus returns", async () => {
    const user = userEvent.setup();
    function Host() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>Add old due</button>
          {open && (
            <InputDialog
              t={t}
              title="Add old due"
              subtitle="Abdul Karim · F-0001"
              primaryLabel="Save old due for Abdul Karim"
              onCancel={() => setOpen(false)}
              onSubmit={(event) => event.preventDefault()}
            >
              <label>Amount (BDT) *<input /></label>
            </InputDialog>
          )}
        </>
      );
    }
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Add old due" });
    await user.click(opener);
    expect(screen.getByRole("dialog", { name: "Add old due" })).toBeTruthy();
    expect(screen.getByText("Abdul Karim · F-0001")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save old due for Abdul Karim" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText(/Amount/));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("Bangla labels, submit runs, backdrop cancels", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    const { container } = render(
      <InputDialog
        t={bn}
        title={bn.recordKhajnaPayout}
        primaryLabel={bn.saveKhajnaPayout}
        onCancel={onCancel}
        onSubmit={onSubmit}
      >
        <label>{bn.amount}<input /></label>
      </InputDialog>,
    );
    await user.click(screen.getByRole("button", { name: bn.saveKhajnaPayout }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const backdrop = container.querySelector(".modal-backdrop") as HTMLElement;
    await user.pointer({ keys: "[MouseLeft]", target: backdrop });
    expect(onCancel).toHaveBeenCalled();
  });
});
