// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";
import { addDays, addMonths, DatePicker, formatDate, parseIso, toIso } from "./DatePicker";
import { filterOptions, SearchableSelect } from "./SearchableSelect";
import { formatTime, parseTime, TimePicker, toTimeValue } from "./TimePicker";

afterEach(cleanup);

const options = [
  { value: "1", label: "Rahim", subtitle: "৳1,000.00" },
  { value: "2", label: "Karim Traders", subtitle: "৳2,000.00" },
  { value: "3", label: "Rahima", subtitle: "৳500.00" },
];

describe("SearchableSelect", () => {
  it("filters options by label and subtitle", () => {
    expect(filterOptions(options, "rahim").map((option) => option.value)).toEqual(["1", "3"]);
    expect(filterOptions(options, "2,000").map((option) => option.value)).toEqual(["2"]);
    expect(filterOptions(options, "")).toHaveLength(3);
  });

  it("selects with keyboard after typing to search", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SearchableSelect label="Farmer" value="" options={options} onChange={onChange} placeholder="Search" />,
    );
    const combobox = screen.getByRole("combobox", { name: /Farmer/ });
    await user.click(combobox);
    await user.keyboard("rahima");
    expect(screen.getByRole("option", { name: /Rahima/ })).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("3");
  });

  it("moves highlight with arrows and Escape closes unchanged", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<SearchableSelect label="Farmer" value="1" options={options} onChange={onChange} />);
    const combobox = screen.getByRole("combobox", { name: /Farmer/ });
    await user.click(combobox);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenCalledWith("2");
    await user.click(combobox);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("popover behavior", () => {
  it("opening one dropdown closes the other and keeps the selected value visible", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SearchableSelect label="Theme" value="light" searchable={false}
          options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }]}
          onChange={vi.fn()} />
        <SearchableSelect label="Language" value="en" searchable={false}
          options={[{ value: "en", label: "English" }, { value: "bn", label: "Bangla" }]}
          onChange={vi.fn()} />
      </>,
    );
    const theme = screen.getByRole("combobox", { name: /Theme/ });
    await user.click(theme);
    expect(screen.getAllByRole("listbox")).toHaveLength(1);
    expect((theme as HTMLInputElement).value).toBe("Light");
    await user.click(screen.getByRole("combobox", { name: /Language/ }));
    expect(screen.getAllByRole("listbox")).toHaveLength(1);
    expect(screen.getByRole("option", { name: /English/ })).toBeTruthy();
  });
});

describe("DatePicker", () => {
  it("does ISO date math and localized formatting", () => {
    expect(toIso(addDays(parseIso("2026-12-26")!, 5))).toBe("2026-12-31");
    expect(toIso(addMonths(parseIso("2026-01-31")!, 1))).toBe("2026-02-28");
    expect(formatDate("2026-12-26", "en")).toContain("2026");
    expect(formatDate("2026-12-26", "bn")).toContain("২০২৬");
  });

  it("selects a day by keyboard arrows and Enter", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState("2026-12-26");
      return (
        <DatePicker label="Business date" value={value} onChange={setValue} locale="en" todayLabel="Today" />
      );
    }
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /Business date/ }));
    await user.keyboard("{ArrowRight}{ArrowDown}");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("button", { name: /Business date/ }).textContent).toContain("3 Jan 2027");
  });

  it("navigates months with PageDown", async () => {
    const user = userEvent.setup();
    render(
      <DatePicker
        label="Business date"
        value="2026-12-26"
        onChange={() => undefined}
        locale="en"
        todayLabel="Today"
      />,
    );
    await user.click(screen.getByRole("button", { name: /Business date/ }));
    await user.keyboard("{PageDown}");
    expect(screen.getByText(/January 2027/)).toBeTruthy();
  });
});

describe("TimePicker", () => {
  it("parses and formats 12-hour time", () => {
    expect(parseTime("13:45")).toEqual({ hour: 13, minute: 45 });
    expect(toTimeValue(0, 5)).toBe("00:05");
    expect(formatTime("13:45", "en")).toContain("1:45");
  });

  it("changes hour, minute, and period", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [value, setValue] = useState("09:00");
      return <TimePicker label="Time" value={value} onChange={setValue} locale="en" />;
    }
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /Time/ }));
    await user.click(screen.getByRole("option", { name: "11" }));
    await user.click(screen.getByRole("option", { name: "30" }));
    await user.click(screen.getByRole("option", { name: "PM" }));
    expect(screen.getByRole("button", { name: /Time/ }).textContent).toContain("11:30");
  });
});

describe("Checkbox", () => {
  it("toggles with click and Space", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [checked, setChecked] = useState(false);
      return <Checkbox label="Show inactive" checked={checked} onChange={setChecked} />;
    }
    render(<Harness />);
    const box = screen.getByRole("checkbox", { name: "Show inactive" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    await user.click(box);
    expect(box.getAttribute("aria-checked")).toBe("true");
    box.focus();
    await user.keyboard(" ");
    expect(box.getAttribute("aria-checked")).toBe("false");
  });
});
