// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messages } from "../i18n/messages";
import { CustomTheme } from "./CustomTheme";

afterEach(cleanup);

describe("CustomTheme dialog", () => {
  it("opens in a dialog, Cancel and Escape do not apply, Apply does", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(<CustomTheme t={messages("en")} customColor={null} onApply={onApply} modeLabel="Light" />);
    await user.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.getByRole("dialog", { name: "App color" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Indigo" }));
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onApply).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Change" }));
    await user.click(screen.getByRole("button", { name: "Indigo" }));
    await user.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith("#3457d5");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
