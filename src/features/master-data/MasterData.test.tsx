// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { MasterData } from "./MasterData";

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => false,
  api: {},
}));

const t = messages("en");

function renderMaster() {
  return render(
    <MasterData
      t={t}
      date="2026-12-26"
      farmers={[]}
      wholesalers={[]}
      items={[{ id: "item-1", name: "Onion", active: true, revision: 1 }]}
      units={[{ id: "unit-1", name: "Kilogram", symbol: "kg", active: true, revision: 1 }]}
      priceRules={[]}
      refreshKey={0}
      onChanged={vi.fn(async () => {})}
      notify={vi.fn()}
      partyKind="farmer"
      onPartyKindChange={vi.fn()}
      onOpenProfile={vi.fn()}
    />,
  );
}

afterEach(cleanup);

describe("MasterData tabs", () => {
  it("shows one task at a time with an enroll empty state", () => {
    renderMaster();
    for (const label of [t.farmers, t.wholesalers, t.items, t.units, t.priceRules]) {
      expect(screen.getByRole("tab", { name: new RegExp(label) })).toBeTruthy();
    }
    expect(screen.getByText(t.noFarmersYet)).toBeTruthy();
    expect(screen.queryByText("Onion")).toBeNull();
    expect(screen.queryByText("0–0 of 0")).toBeNull();
  });

  it("opens enrollment in a dialog from the primary button", () => {
    renderMaster();
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(t.enrollFarmer) })[0]!);
    expect(screen.getByRole("dialog", { name: t.enrollFarmer })).toBeTruthy();
  });

  it("switches to items and price rules lists", () => {
    renderMaster();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.items) }));
    expect(screen.getByText("Onion")).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: new RegExp(t.priceRules) }));
    expect(screen.getByText(t.noPriceRulesMasterYet)).toBeTruthy();
  });

  it("keeps merge behind a separate dialog", () => {
    renderMaster();
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(t.mergeParties) }));
    expect(screen.getByRole("dialog", { name: t.mergeParties })).toBeTruthy();
    expect(screen.getByText(new RegExp("same person was enrolled twice"))).toBeTruthy();
  });
});
