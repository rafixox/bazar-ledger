// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { messages, setMoneyLocale } from "../i18n/messages";
import { TextField } from "./Field";

afterEach(() => {
  cleanup();
  setMoneyLocale("en");
});

function Harness({ onValue }: { onValue: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <TextField
      label="Amount"
      field="amount"
      numeric="money"
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
    />
  );
}

describe("numeric TextField", () => {
  it("shows Bangla digits, keeps canonical value, blocks letters with message", () => {
    setMoneyLocale("bn");
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText(/Amount/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "৬৪,৭৯" } });
    expect(onValue).toHaveBeenLastCalledWith("64.79");
    expect(input.value).toBe("৬৪.৭৯");
    fireEvent.change(input, { target: { value: "৬৪a" } });
    expect(onValue).toHaveBeenLastCalledWith("64");
    expect(screen.getByText(messages("bn").valNumberOnly)).toBeTruthy();
    fireEvent.change(input, { target: { value: "৬৪৫" } });
    expect(screen.queryByText(messages("bn").valNumberOnly)).toBeNull();
  });

  it("paste of grouped amount cleans to canonical", () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText(/Amount/) as HTMLInputElement;
    fireEvent.change(input, { target: { value: "38,344.00" } });
    expect(onValue).toHaveBeenLastCalledWith("38344.00");
    expect(input.value).toBe("38344.00");
  });
});
