// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DATE_FORMAT,
  formatDisplayDate,
  formatDisplayDateTime,
  storedDateFormat,
  storeDateFormat,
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
});
