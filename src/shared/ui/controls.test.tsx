// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";
import { addDays, addMonths, DatePicker, formatDate, parseIso, toIso } from "./DatePicker";
import { filterOptions, hasExactOption, SearchableSelect } from "./SearchableSelect";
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
    // Bangla-digit search matches Latin phone/code/amount text and back.
    const parties = [{ value: "9", label: "Rahim", code: "F-0001", subtitle: "০১৭০০০০০১০১" }];
    expect(filterOptions(parties, "01700")).toHaveLength(1);
    expect(filterOptions(parties, "F-০০০১")).toHaveLength(1);
    expect(filterOptions(options, "২০০০")).toHaveLength(1);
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

describe("SearchableSelect identity and add button", () => {
  it("shows code beside selected name, due detail, and searches code and phone", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(
      <SearchableSelect
        label="Farmer"
        value="1"
        options={[
          { value: "1", code: "F-0001", label: "Rahim Uddin", detail: "Payable due: ৳1,250.00", detailTone: "due", subtitle: "01700000101" },
          { value: "2", code: "F-0002", label: "Karim Mia", detail: "Advance paid: ৳500.00", detailTone: "advance", subtitle: "01700000102" },
        ]}
        onChange={vi.fn()}
        addLabel="Enroll farmer"
        addText="Add"
        onAdd={onAdd}
      />,
    );
    const combobox = screen.getByRole("combobox", { name: /Farmer/ }) as HTMLInputElement;
    expect(combobox.value).toBe("F-0001 Rahim Uddin");
    expect(screen.getByText("Payable due: ৳1,250.00")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Enroll farmer" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listbox")).toBeNull();
    await user.click(combobox);
    await user.keyboard("F-0002");
    expect(screen.getByRole("option", { name: /F-0002.*Karim Mia.*Advance paid/ })).toBeTruthy();
    await user.clear(combobox);
    await user.keyboard("01700000101");
    expect(screen.getByRole("option", { name: /Rahim Uddin/ })).toBeTruthy();
  });
});

describe("SearchableSelect empty states", () => {
  it("shows a proper empty message with an enroll action when there are no options", async () => {
    const user = userEvent.setup();
    const onEmptyAction = vi.fn();
    render(
      <SearchableSelect
        label="Farmer"
        value=""
        options={[]}
        onChange={vi.fn()}
        placeholder="Search"
        emptyText="No farmers yet. Enroll the first farmer."
        emptyActionLabel="Enroll farmer"
        onEmptyAction={onEmptyAction}
      />,
    );
    await user.click(screen.getByRole("combobox", { name: /Farmer/ }));
    expect(screen.getByText("No farmers yet. Enroll the first farmer.")).toBeTruthy();
    expect(screen.queryByText("-")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Enroll farmer" }));
    expect(onEmptyAction).toHaveBeenCalledTimes(1);
  });

  it("distinguishes no search match and offers clear", async () => {
    const user = userEvent.setup();
    render(
      <SearchableSelect
        label="Farmer"
        value=""
        options={options}
        onChange={vi.fn()}
        placeholder="Search"
        emptyText="No farmers yet."
        noMatchText="No match for this search."
        clearLabel="Clear"
      />,
    );
    const combobox = screen.getByRole("combobox", { name: /Farmer/ });
    await user.click(combobox);
    await user.keyboard("zzzz");
    expect(screen.getByText("No match for this search.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.getByRole("option", { name: /Karim/ })).toBeTruthy();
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

describe("SearchableSelect add-from-search row", () => {
  function renderPicker(onCreate = vi.fn()) {
    render(
      <SearchableSelect
        label="Farmer"
        value=""
        options={options}
        onChange={vi.fn()}
        placeholder="Search"
        addLabel="Add farmer"
        addText="Add"
        onAdd={vi.fn()}
        onCreate={onCreate}
      />,
    );
    return { onCreate, combobox: screen.getByRole("combobox", { name: /Farmer/ }) };
  }

  it("no match shows Add beside the searched name and creates with it trimmed", async () => {
    const user = userEvent.setup();
    const { onCreate, combobox } = renderPicker();
    await user.click(combobox);
    await user.keyboard("  Rahim Uddin  ");
    const row = screen.getByRole("option", { name: /Add farmer “Rahim Uddin”/ });
    await user.click(row);
    expect(onCreate).toHaveBeenCalledWith("Rahim Uddin");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("partial matches keep the Add row at the bottom, exact match hides it", async () => {
    const user = userEvent.setup();
    const { combobox } = renderPicker();
    await user.click(combobox);
    await user.keyboard("Rahi");
    const rows = screen.getAllByRole("option");
    expect(rows[rows.length - 1]?.textContent).toContain("Add farmer “Rahi”");
    await user.clear(combobox);
    await user.keyboard("rahim");
    expect(screen.queryByRole("option", { name: /Add farmer/ })).toBeNull();
    expect(screen.getAllByRole("option").length).toBeGreaterThan(0);
  });

  it("exact match ignores case, spacing, punctuation and code", () => {
    const coded = [{ value: "1", code: "F-0001", label: "Rahim Uddin" }];
    expect(hasExactOption(coded, "  rahim   uddin ")).toBe(true);
    expect(hasExactOption(coded, "Rahim-Uddin")).toBe(true);
    expect(hasExactOption(coded, "f 0001")).toBe(true);
    expect(hasExactOption(coded, "Rahim Uddin Mia")).toBe(false);
  });

  it("arrow keys reach the Add row and Enter activates it", async () => {
    const user = userEvent.setup();
    const { onCreate, combobox } = renderPicker();
    await user.click(combobox);
    await user.keyboard("Rahi");
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onCreate).toHaveBeenCalledWith("Rahi");
  });

  it("cancelled add keeps the search text when the picker reopens", async () => {
    const user = userEvent.setup();
    const { combobox } = renderPicker();
    await user.click(combobox);
    await user.keyboard("New Person");
    await user.click(screen.getByRole("option", { name: /Add farmer “New Person”/ }));
    await user.click(combobox);
    expect((combobox as HTMLInputElement).value).toBe("New Person");
    expect(screen.getByRole("option", { name: /Add farmer “New Person”/ })).toBeTruthy();
  });

  it("Bangla search text is preserved exactly in the Add row", async () => {
    const user = userEvent.setup();
    const { onCreate, combobox } = renderPicker();
    await user.click(combobox);
    await user.keyboard("রহিম উদ্দিন");
    await user.click(screen.getByRole("option", { name: /Add farmer “রহিম উদ্দিন”/ }));
    expect(onCreate).toHaveBeenCalledWith("রহিম উদ্দিন");
  });

  it("empty database search still offers Add for the typed name", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(
      <SearchableSelect
        label="Item"
        value=""
        options={[]}
        onChange={vi.fn()}
        placeholder="Search"
        emptyText="No items yet."
        addLabel="Add item"
        addText="Add"
        onAdd={vi.fn()}
        onCreate={onCreate}
      />,
    );
    await user.click(screen.getByRole("combobox", { name: /Item/ }));
    await user.keyboard("Green chilli");
    await user.click(screen.getByRole("option", { name: /Add item “Green chilli”/ }));
    expect(onCreate).toHaveBeenCalledWith("Green chilli");
  });
});

describe("DatePicker", () => {
  it("does ISO date math and localized formatting", () => {
    expect(toIso(addDays(parseIso("2026-12-26")!, 5))).toBe("2026-12-31");
    expect(toIso(addMonths(parseIso("2026-01-31")!, 1))).toBe("2026-02-28");
    expect(formatDate("2026-12-26", "en")).toBe("26 Dec 26");
    expect(formatDate("2026-12-26", "en", "d-mmm-yyyy")).toContain("2026");
    expect(formatDate("2026-12-26", "bn", "d-mmm-yyyy")).toContain("২০২৬");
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
    expect(screen.getByRole("button", { name: /Business date/ }).textContent).toContain("3 Jan 27");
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
    await user.click(screen.getByRole("button", { name: "11" }));
    await user.click(screen.getByRole("button", { name: "30" }));
    await user.click(screen.getByRole("button", { name: "PM" }));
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
