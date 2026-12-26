// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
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

  it("clamps pages after items are removed", () => {
    expect(pageCount(132, 25)).toBe(6);
    expect(clampPage(5, 20, 25)).toBe(0);
    expect(clampPage(-1, 20, 25)).toBe(0);
    expect(clampPage(2, 0, 25)).toBe(0);
  });
});
