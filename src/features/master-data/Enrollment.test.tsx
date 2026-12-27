// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { messages } from "../../shared/i18n/messages";
import { Enrollment } from "./Enrollment";

const existing = {
  id: "party-1",
  code: "F-0001",
  kind: "farmer" as const,
  name: "Rahim Uddin",
  phone: "01712345678",
  address: "Charpara",
  active: true,
  merged_into_id: null,
  balance: "750.00",
  revision: 1, has_photo: false
};

const checkPartyDuplicates = vi.fn();
const createParty = vi.fn();
const updateParty = vi.fn();

vi.mock("../../shared/api/client", () => ({
  isDesktop: () => true,
  api: {
    checkPartyDuplicates: (...args: unknown[]) => checkPartyDuplicates(...args),
    createParty: (...args: unknown[]) => createParty(...args),
    updateParty: (...args: unknown[]) => updateParty(...args),
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  checkPartyDuplicates.mockReset();
  createParty.mockReset();
  updateParty.mockReset();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function typeName(value: string) {
  fireEvent.change(screen.getByLabelText(/Name/), { target: { value } });
  await act(async () => {
    vi.advanceTimersByTime(400);
  });
}

describe("Enrollment duplicate prevention", () => {
  it("blocks exact duplicates and offers use-existing", async () => {
    checkPartyDuplicates.mockResolvedValue({
      exact: [{ party: existing, match_type: "exact", last_activity: "2026-12-01" }],
      warnings: [],
    });
    const onEnrolled = vi.fn();
    render(
      <Enrollment t={messages("en")} kind="farmer" date="2026-12-26" notify={vi.fn()} onEnrolled={onEnrolled} />,
    );
    await typeName("Rahim Uddin");
    expect(screen.getByText(/Already enrolled/)).toBeTruthy();
    expect(screen.getByText(/F-0001 Rahim Uddin/)).toBeTruthy();
    const enrollButton = screen.getByRole("button", { name: "Add farmer" });
    expect((enrollButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Use existing" }));
    expect(onEnrolled).toHaveBeenCalledWith(existing);
    expect(createParty).not.toHaveBeenCalled();
  });

  it("requires different-person confirmation for similar names, then enrolls", async () => {
    checkPartyDuplicates.mockResolvedValue({
      exact: [],
      warnings: [{ party: existing, match_type: "same_name", last_activity: null }],
    });
    createParty.mockResolvedValue({ ...existing, id: "party-2", code: "F-0002" });
    const onEnrolled = vi.fn();
    render(
      <Enrollment t={messages("en")} kind="farmer" date="2026-12-26" notify={vi.fn()} onEnrolled={onEnrolled} />,
    );
    await typeName("Rahim Uddin");
    expect(screen.getByText(/Possible duplicate/)).toBeTruthy();
    const enrollButton = screen.getByRole("button", { name: "Add farmer" });
    // Button stays enabled; pressing it explains the confirmation.
    expect((enrollButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(enrollButton);
    expect(screen.getByText(/Tick the box if this is a different person/)).toBeTruthy();
    expect(createParty).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: /different person/ }));
    await act(async () => {
      fireEvent.click(enrollButton);
    });
    expect(createParty).toHaveBeenCalledWith(
      "farmer",
      "Rahim Uddin",
      "",
      "",
      true,
      "",
      "2026-12-26",
    );
    expect(onEnrolled).toHaveBeenCalledWith(
      expect.objectContaining({ code: "F-0002" }),
    );
  });
});
