import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { LeaveSessionButton } from "./leave-session-button";
import { leaveSession } from "../actions";

vi.mock("../actions", () => ({ leaveSession: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

const renderButton = (locale: Locale = "en") =>
  renderWithIntl(
    <LeaveSessionButton sessionId={SESSION_ID} title="Upper body" />,
    { locale },
  );

afterEach(() => {
  vi.resetAllMocks();
});

describe("LeaveSessionButton", () => {
  it("asks for confirmation; Cancel keeps the user in the session", async () => {
    const user = userEvent.setup();
    renderButton();

    await user.click(screen.getByRole("button", { name: "Leave session" }));

    const dialog = screen.getByRole("alertdialog", { name: "Leave session?" });
    expect(dialog).toHaveAccessibleDescription(
      "You won’t see Upper body anymore and can’t log sets in it. Sets you’ve already logged stay in your history.",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(leaveSession).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Leave session" })).toHaveFocus();
  });

  it("leaves after confirming, with a spinner, then a toast", async () => {
    const user = userEvent.setup();
    let finishAction = (): void => undefined;
    vi.mocked(leaveSession).mockReturnValueOnce(
      new Promise((resolve) => {
        finishAction = () => resolve({ ok: true, data: undefined });
      }),
    );
    renderButton();

    await user.click(screen.getByRole("button", { name: "Leave session" }));
    await user.click(screen.getByRole("button", { name: "Leave" }));

    expect(leaveSession).toHaveBeenCalledWith({ sessionId: SESSION_ID });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Leaving the session Leave session" }),
    ).toHaveAttribute("aria-busy", "true");
    finishAction();
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("You left Upper body"),
    );
  });

  it.each([
    {
      error: "NOT_FOUND",
      message: "This session has changed. The page is up to date now.",
    },
    { error: "FORBIDDEN", message: "You don’t have permission to do that." },
  ] as const)("shows a toast on $error", async ({ error, message }) => {
    const user = userEvent.setup();
    vi.mocked(leaveSession).mockResolvedValueOnce({ ok: false, error });
    renderButton();

    await user.click(screen.getByRole("button", { name: "Leave session" }));
    await user.click(screen.getByRole("button", { name: "Leave" }));

    await waitFor(() => expect(showToast).toHaveBeenCalledWith(message));
    expect(screen.getByRole("button", { name: "Leave session" })).toBeEnabled();
  });

  it("is translated to Lithuanian", async () => {
    const user = userEvent.setup();
    renderButton("lt");

    await user.click(
      screen.getByRole("button", { name: "Palikti treniruotę" }),
    );

    expect(
      screen.getByRole("alertdialog", { name: "Palikti treniruotę?" }),
    ).toHaveAccessibleDescription(
      "Nebematysite treniruotės „Upper body“ ir negalėsite joje registruoti serijų. Jau užregistruotos serijos liks jūsų istorijoje.",
    );
    expect(screen.getByRole("button", { name: "Atšaukti" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Palikti" })).toBeVisible();
  });
});
