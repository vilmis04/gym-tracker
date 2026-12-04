import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Buddy } from "@/features/buddies/buddies.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { InviteBuddiesSheet } from "./invite-buddies-sheet";
import { inviteToSession } from "../actions";

import type { SessionParticipant } from "../sessions.types";

vi.mock("../actions", () => ({ inviteToSession: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

const createBuddy = (name: string): Buddy => ({
  connectionId: `connection_${name}`,
  user: { id: `user_${name}`, displayName: name, avatarUrl: null },
  buddiesSince: "2026-11-01T10:00:00Z",
  lastTrainedTogetherAt: null,
});

const createParticipant = (
  name: string,
  inviteStatus: SessionParticipant["inviteStatus"],
): SessionParticipant => ({
  role: "participant",
  inviteStatus,
  user: { id: `user_${name}`, displayName: name, avatarUrl: null },
});

const renderSheet = (
  buddies: Buddy[],
  participants: SessionParticipant[] = [],
) => {
  const onOpenChange = vi.fn();
  renderWithIntl(
    <InviteBuddiesSheet
      sessionId={SESSION_ID}
      participants={participants}
      buddies={buddies}
      isOpen
      onOpenChange={onOpenChange}
      onCloseAutoFocus={vi.fn()}
    />,
    { locale: "en" },
  );
  return onOpenChange;
};

afterEach(() => {
  vi.resetAllMocks();
});

describe("InviteBuddiesSheet", () => {
  it("offers buddies who aren't going or invited, including those who declined", async () => {
    const user = userEvent.setup();
    vi.mocked(inviteToSession).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    const onOpenChange = renderSheet(
      ["Jonas", "Ona", "Rūta", "Tomas"].map(createBuddy),
      [
        createParticipant("Jonas", "accepted"),
        createParticipant("Ona", "invited"),
        createParticipant("Rūta", "declined"),
      ],
    );

    expect(
      screen.queryByRole("button", { name: "Jonas" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Ona" }),
    ).not.toBeInTheDocument();
    const invite = screen.getByRole("button", { name: "Invite" });
    expect(invite).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Rūta" }));
    await user.click(screen.getByRole("button", { name: "Tomas" }));
    await user.click(screen.getByRole("button", { name: "Invite 2" }));

    expect(inviteToSession).toHaveBeenCalledWith({
      sessionId: SESSION_ID,
      inviteeIds: ["user_Rūta", "user_Tomas"],
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("2 invitations sent"),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("says when someone can't be invited anymore and stays open", async () => {
    const user = userEvent.setup();
    vi.mocked(inviteToSession).mockResolvedValueOnce({
      ok: false,
      error: "FORBIDDEN",
    });
    const onOpenChange = renderSheet([createBuddy("Tomas")]);

    await user.click(screen.getByRole("button", { name: "Tomas" }));
    await user.click(screen.getByRole("button", { name: "Invite 1" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Someone you chose can’t be invited anymore. Check who’s coming and try again.",
      ),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("says when every buddy is already on the session", () => {
    renderSheet(
      [createBuddy("Jonas")],
      [createParticipant("Jonas", "invited")],
    );

    expect(
      screen.getByText("All your buddies are already on this session."),
    ).toBeInTheDocument();
  });
});
