// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages, setMoneyLocale } from "../i18n/messages";
import { Pagination, clampPage, pageCount } from "./Pagination";

afterEach(() => cleanup());

describe("Pagination", () => {
  it("shows range, total, and navigates by page buttons", () => {
    const onPage = vi.fn();
    render(
      <Pagination
        t={messages("en")}
        total={132}
        page={0}
        pageSize={25}
        onPage={onPage}
        onPageSize={vi.fn()}
      />,
    );
    expect(screen.getByText("1–25 of 132")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(onPage).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByRole("button", { name: "Page 6" }));
    expect(onPage).toHaveBeenCalledWith(5);
    expect(
      (screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("renders nothing when there are no rows", () => {
    const { container } = render(
      <Pagination t={messages("en")} total={0} page={0} pageSize={25} onPage={vi.fn()} onPageSize={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows only the count for a short list", () => {
    const t = messages("en");
    render(<Pagination t={t} total={3} page={0} pageSize={25} onPage={vi.fn()} onPageSize={vi.fn()} />);
    expect(screen.getByText("1–3 of 3")).toBeTruthy();
    expect(screen.queryByText(t.perPage)).toBeNull();
    expect(screen.queryByLabelText(t.nextPage)).toBeNull();
  });

  it("shows readable page size buttons and reports changes", () => {
    const t = messages("en");
    const onPageSize = vi.fn();
    render(<Pagination t={t} total={80} page={0} pageSize={25} onPage={vi.fn()} onPageSize={onPageSize} />);
    expect(screen.getByText(t.perPage)).toBeTruthy();
    expect(screen.getByRole("button", { name: "25" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "50" }));
    expect(onPageSize).toHaveBeenCalledWith(50);
  });

  it("shows Bangla digits for range, pages and page size", () => {
    setMoneyLocale("bn");
    render(<Pagination t={messages("bn")} total={132} page={0} pageSize={25} onPage={vi.fn()} onPageSize={vi.fn()} />);
    expect(screen.getByText("১–২৫ এর মধ্যে ১৩২")).toBeTruthy();
    expect(screen.getByRole("button", { name: "৫০" })).toBeTruthy();
    setMoneyLocale("en");
  });

  it("clamps pages after items are removed", () => {
    expect(pageCount(132, 25)).toBe(6);
    expect(clampPage(5, 20, 25)).toBe(0);
    expect(clampPage(-1, 20, 25)).toBe(0);
    expect(clampPage(2, 0, 25)).toBe(0);
  });
});
