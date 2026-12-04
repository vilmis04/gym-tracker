import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionInvitationBanner } from "./session-invitation-banner";
import { acceptSessionInvitation, declineSessionInvitation } from "../actions";

vi.mock("../actions", () => ({
  acceptSessionInvitation: vi.fn(),
  declineSessionInvitation: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

const renderBanner = ({
  inviterName = "Jonas Petraitis",
  locale = "en",
}: { inviterName?: string | null; locale?: Locale } = {}) =>
  renderWithIntl(
    <SessionInvitationBanner
      sessionId={SESSION_ID}
      title="Upper body"
      inviterName={inviterName}
    />,
    { locale },
  );

afterEach(() => {
  vi.resetAllMocks();
});

describe("SessionInvitationBanner", () => {
  it("asks to join, naming who invited", () => {
    renderBanner();

    const banner = screen.getByRole("region", { name: "Invitation" });
    expect(banner).toHaveTextContent(
      "Jonas Petraitis invited you. Join?DeclineAccept",
    );
    expect(screen.getByText("Jonas Petraitis")).toHaveClass("font-medium");
  });

  it("says “You’re invited” when the inviter’s account is gone", () => {
    renderBanner({ inviterName: null });

    expect(
      screen.getByRole("region", { name: "Invitation" }),
    ).toHaveTextContent("You’re invited. Join?");
  });

  it("accepts with a spinner on Accept, then confirms with a toast", async () => {
    const user = userEvent.setup();
    let finishAction = (): void => undefined;
    vi.mocked(acceptSessionInvitation).mockReturnValueOnce(
      new Promise((resolve) => {
        finishAction = () => resolve({ ok: true, data: undefined });
      }),
    );
    renderBanner();

    await user.click(
      screen.getByRole("button", { name: "Accept invitation to Upper body" }),
    );

    expect(acceptSessionInvitation).toHaveBeenCalledWith({
      sessionId: SESSION_ID,
    });
    const busyButton = screen.getByRole("button", {
      name: "Joining the session Accept",
    });
    expect(busyButton).toHaveAttribute("aria-busy", "true");
    expect(
      screen.getByRole("button", { name: "Decline invitation to Upper body" }),
    ).toBeDisabled();
    finishAction();
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("You joined Upper body"),
    );
  });

  it("declines and confirms with a toast", async () => {
    const user = userEvent.setup();
    vi.mocked(declineSessionInvitation).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    renderBanner();

    await user.click(
      screen.getByRole("button", { name: "Decline invitation to Upper body" }),
    );

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Invitation to Upper body declined",
      ),
    );
  });

  it.each(["NOT_FOUND", "CONFLICT"] as const)(
    "says the invitation changed on %s",
    async (error) => {
      const user = userEvent.setup();
      vi.mocked(acceptSessionInvitation).mockResolvedValueOnce({
        ok: false,
        error,
      });
      renderBanner();

      await user.click(
        screen.getByRole("button", { name: "Accept invitation to Upper body" }),
      );

      await waitFor(() =>
        expect(showToast).toHaveBeenCalledWith(
          "This invitation has changed. The page is up to date now.",
        ),
      );
      expect(
        screen.getByRole("button", { name: "Accept invitation to Upper body" }),
      ).toBeEnabled();
    },
  );

  it("is translated to Lithuanian", () => {
    renderBanner({ locale: "lt" });

    expect(screen.getByRole("region", { name: "Kvietimas" })).toHaveTextContent(
      "Jonas Petraitis kviečia jus į treniruotę. Prisijungsite?AtmestiPriimti",
    );
    expect(
      screen.getByRole("button", { name: "Priimti kvietimą: Upper body" }),
    ).toBeVisible();
  });
});
