import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { BuddyInviteCard } from "./buddy-invite-card";
import { sendBuddyRequest } from "../actions";

import type { BuddyRelation, UserSearchResult } from "../buddies.types";

vi.mock("../actions", () => ({
  sendBuddyRequest: vi.fn(),
  acceptBuddyRequest: vi.fn(),
  cancelBuddyRequest: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const createInviter = (relation: BuddyRelation): UserSearchResult => ({
  id: "user_tomas",
  displayName: "Tomas Žukauskas",
  avatarUrl: null,
  relation,
});

const renderCard = (relation: BuddyRelation, locale: Locale = "en") => {
  const user = userEvent.setup();
  const view = renderWithIntl(
    <BuddyInviteCard inviter={createInviter(relation)} />,
    { locale },
  );
  return { user, ...view };
};

describe("BuddyInviteCard", () => {
  it("shows the inviter with Send request, which sends it", async () => {
    vi.mocked(sendBuddyRequest).mockResolvedValue({
      ok: true,
      data: { status: "requested" },
    });
    const { user, rerender } = renderCard("none");

    expect(
      screen.getByRole("heading", { level: 2, name: "Tomas Žukauskas" }),
    ).toBeVisible();
    expect(screen.getByText("Invites you to be gym buddies")).toBeVisible();
    const sendButton = screen.getByRole("button", {
      name: "Send request to Tomas Žukauskas",
    });
    expect(sendButton).toHaveTextContent("Send request");

    await user.click(sendButton);

    expect(sendBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Request sent to Tomas Žukauskas"),
    );
    // What the action's `refresh()` renders.
    rerender(<BuddyInviteCard inviter={createInviter("pending_out")} />);
    expect(
      screen.getByText("Request sent. You’ll be buddies once they accept."),
    ).toHaveFocus();
    expect(screen.getByRole("link", { name: "Go to Buddies" })).toHaveAttribute(
      "href",
      "/en/buddies",
    );
  });

  it("accepts their request when they had already asked", async () => {
    vi.mocked(sendBuddyRequest).mockResolvedValue({
      ok: true,
      data: { status: "became_buddies" },
    });
    const { user } = renderCard("pending_in");

    expect(screen.getByText("Wants to be your gym buddy")).toBeVisible();
    await user.click(
      screen.getByRole("button", {
        name: "Accept request from Tomas Žukauskas",
      }),
    );

    expect(sendBuddyRequest).toHaveBeenCalledWith({ userId: "user_tomas" });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "You and Tomas Žukauskas are now gym buddies",
      ),
    );
  });

  it.each([
    ["pending_out", "Request sent. You’ll be buddies once they accept."],
    ["buddy", "You’re already gym buddies"],
  ] as const)(
    "has nothing to send when the relation is %s",
    (relation, message) => {
      renderCard(relation);

      expect(screen.getByText(message)).toBeVisible();
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Go to Buddies" })).toBeVisible();
    },
  );

  it("says when a declined request can be sent again", async () => {
    vi.mocked(sendBuddyRequest).mockResolvedValue({
      ok: true,
      data: { status: "cooldown", allowedAt: "2026-12-20T10:00:00Z" },
    });
    const { user } = renderCard("none");

    await user.click(screen.getByRole("button", { name: /^Send request/ }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "You can’t send Tomas Žukauskas a request yet",
        { description: "You can send a new one from December 20, 2026." },
      ),
    );
  });

  it("is translated", () => {
    renderCard("none", "lt");

    expect(
      screen.getByText("Kviečia tapti treniruočių draugais"),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Siųsti kvietimą: Tomas Žukauskas" }),
    ).toHaveTextContent("Siųsti kvietimą");
  });
});
