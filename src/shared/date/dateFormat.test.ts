// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DATE_FORMAT,
  DEFAULT_TIME_FORMAT,
  formatBusinessDateTime,
  formatDisplayDate,
  formatDisplayDateTime,
  formatDisplayTime,
  storedDateFormat,
  storedTimeFormat,
  storeDateFormat,
  storeTimeFormat,
} from "./dateFormat";

describe("date format preference", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to 12 Dec 26 for existing users", () => {
    expect(DEFAULT_DATE_FORMAT).toBe("d-mmm-yy");
    expect(storedDateFormat()).toBe("d-mmm-yy");
    expect(formatDisplayDate("2026-12-12", "en")).toBe("12 Dec 26");
  });

  it("formats every option from ISO without changing the value", () => {
    expect(formatDisplayDate("2026-12-12", "en", "d-mmm-yyyy")).toBe("12 Dec 2026");
    expect(formatDisplayDate("2026-12-12", "en", "yyyy-mm-dd")).toBe("2026-12-12");
    expect(formatDisplayDate("2026-12-12", "en", "dd/mm/yyyy")).toBe("12/12/2026");
    expect(formatDisplayDate("2026-12-12", "en", "dd-mm-yyyy")).toBe("12-12-2026");
  });

  it("localizes Bangla month and numerals", () => {
    expect(formatDisplayDate("2026-12-12", "bn", "d-mmm-yy")).toContain("ডিসে");
    expect(formatDisplayDate("2026-12-12", "bn", "dd/mm/yyyy")).toBe("১২/১২/২০২৬");
    expect(formatDisplayDate("2026-12-12", "bn", "yyyy-mm-dd")).toBe("২০২৬-১২-১২");
  });

  it("persists the choice and ignores invalid stored values", () => {
    storeDateFormat("dd/mm/yyyy");
    expect(storedDateFormat()).toBe("dd/mm/yyyy");
    localStorage.setItem("bazar-ledger-date-format", "nope");
    expect(storedDateFormat()).toBe("d-mmm-yy");
  });

  it("formats date-times with the chosen date part", () => {
    expect(formatDisplayDateTime("2026-12-12T10:30:00", "en", "d-mmm-yy")).toContain("12 Dec 26");
  });

  it("shows 12 hour AM/PM by default, midnight and noon included", () => {
    expect(DEFAULT_TIME_FORMAT).toBe("12h");
    expect(storedTimeFormat()).toBe("12h");
    expect(formatDisplayTime("2026-12-26T09:41:00", "en")).toBe("9:41 AM");
    expect(formatDisplayTime("2026-12-26T00:41:00", "en")).toBe("12:41 AM");
    expect(formatDisplayTime("2026-12-26T12:41:00", "en")).toBe("12:41 PM");
    expect(formatDisplayTime("2026-12-26T21:41:00", "en")).toBe("9:41 PM");
    expect(
      formatBusinessDateTime("2026-12-26", "2026-12-26T09:41:00", "en"),
    ).toBe("26 Dec 26, 9:41 AM");
  });

  it("24 hour is an option and the choice persists", () => {
    expect(formatDisplayTime("2026-12-26T21:41:00", "en", "24h")).toBe("21:41");
    expect(formatDisplayTime("2026-12-26T00:41:00", "en", "24h")).toBe("00:41");
    storeTimeFormat("24h");
    expect(storedTimeFormat()).toBe("24h");
    localStorage.setItem("bazar-ledger-time-format", "nope");
    expect(storedTimeFormat()).toBe("12h");
  });

  it("Bangla time uses Bangla numerals with AM/PM", () => {
    expect(formatDisplayTime("2026-12-26T09:41:00", "bn")).toBe("৯:৪১ AM");
    expect(formatDisplayTime("2026-12-26T21:41:00", "bn")).toBe("৯:৪১ PM");
  });

  it("business date stays selected, time comes from the real entry stamp", () => {
    // Backdated sale typed in the next morning: date is the business
    // date, time is when it was entered. Neither is invented.
    expect(
      formatBusinessDateTime("2026-12-24", "2026-12-26T09:41:00", "en"),
    ).toBe("24 Dec 26, 9:41 AM");
    expect(formatBusinessDateTime("2026-12-24", null, "en")).toBe("24 Dec 26");
  });
});
