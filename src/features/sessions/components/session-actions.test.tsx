import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionActions } from "./session-actions";
import {
  cancelSession,
  completeSession,
  leaveSession,
  removeSessionParticipant,
  reopenSession,
} from "../actions";

import type { SessionDetails, SessionViewer } from "../sessions.types";

vi.mock("../actions", () => ({
  startSession: vi.fn(),
  completeSession: vi.fn(),
  reopenSession: vi.fn(),
  cancelSession: vi.fn(),
  leaveSession: vi.fn(),
  updateSessionDetails: vi.fn(),
  inviteToSession: vi.fn(),
  removeSessionParticipant: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const SESSION_ID = "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e";

const OWNER_VIEWER: SessionViewer = {
  userId: "user_alice",
  inviteStatus: "accepted",
  isOwner: true,
  inviterName: null,
};

const MEMBER_VIEWER: SessionViewer = {
  userId: "user_jonas",
  inviteStatus: "accepted",
  isOwner: false,
  inviterName: "Alice Owner",
};

const createSession = (
  overrides: Partial<SessionDetails> = {},
): SessionDetails => ({
  id: SESSION_ID,
  title: "Upper body",
  status: "active",
  scheduledAt: "2026-12-04T16:00:00Z",
  startedAt: "2026-12-04T16:00:00Z",
  completedAt: null,
  isEditable: true,
  location: "Gym+ Ozas",
  ownerId: "user_alice",
  viewer: OWNER_VIEWER,
  participants: [
    {
      role: "owner",
      inviteStatus: "accepted",
      user: { id: "user_alice", displayName: "Alice Owner", avatarUrl: null },
    },
    {
      role: "participant",
      inviteStatus: "accepted",
      user: {
        id: "user_jonas",
        displayName: "Jonas Petraitis",
        avatarUrl: null,
      },
    },
    {
      role: "participant",
      inviteStatus: "declined",
      user: { id: "user_ruta", displayName: "Rūta", avatarUrl: null },
    },
  ],
  ...overrides,
});

const renderActions = (
  session: SessionDetails = createSession(),
  locale: Locale = "en",
) =>
  renderWithIntl(
    <SessionActions
      session={session}
      title="Upper body"
      buddies={[]}
      recentLocations={[]}
    />,
    { locale },
  );

const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole("button", { name: "Session actions" }));
  return screen.getByRole("menu");
};

const getMenuItemNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole("menuitem")
    .map((item) => item.textContent);

afterEach(() => {
  vi.resetAllMocks();
});

describe("SessionActions", () => {
  it("shows the owner's actions only to the owner", async () => {
    const user = userEvent.setup();
    const { unmount } = renderActions();

    expect(getMenuItemNames(await openMenu(user))).toEqual([
      "Session details",
      "Edit details",
      "Invite buddies",
      "Complete session",
      "Cancel session",
    ]);
    unmount();

    renderActions(createSession({ viewer: MEMBER_VIEWER }));
    expect(getMenuItemNames(await openMenu(user))).toEqual([
      "Session details",
      "Complete session",
      "Leave session",
    ]);
  });

  it("completes after a confirmation with a short summary", async () => {
    const user = userEvent.setup();
    vi.mocked(completeSession).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    renderActions();

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Complete session",
      }),
    );
    const dialog = screen.getByRole("alertdialog", {
      name: "Complete session?",
    });
    expect(dialog).toHaveAccessibleDescription(
      "Everyone on Upper body will see it as completed. You can reopen it within 7 days.",
    );
    expect(within(dialog).getByText(/2 people/)).toBeInTheDocument();
    expect(completeSession).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole("button", { name: "Complete" }));

    expect(completeSession).toHaveBeenCalledWith({ sessionId: SESSION_ID });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Upper body completed"),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("keeps the session when the cancel confirmation is dismissed", async () => {
    const user = userEvent.setup();
    renderActions();

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Cancel session",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Keep session" }));

    expect(cancelSession).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Session actions" }),
    ).toHaveFocus();
  });

  it("cancels after confirming; a change made first is reported", async () => {
    const user = userEvent.setup();
    vi.mocked(cancelSession).mockResolvedValueOnce({
      ok: false,
      error: "NOT_FOUND",
    });
    renderActions(createSession({ status: "planned", startedAt: null }));

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Cancel session",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Cancel session" }));

    expect(cancelSession).toHaveBeenCalledWith({ sessionId: SESSION_ID });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session has changed. The page is up to date now.",
      ),
    );
  });

  it("lets a member leave from the menu", async () => {
    const user = userEvent.setup();
    vi.mocked(leaveSession).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    renderActions(createSession({ viewer: MEMBER_VIEWER }));

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Leave session",
      }),
    );
    await user.click(screen.getByRole("button", { name: "Leave" }));

    expect(leaveSession).toHaveBeenCalledWith({ sessionId: SESSION_ID });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("You left Upper body"),
    );
  });

  it("reopens a completed session at once; after the window it says it is locked", async () => {
    const user = userEvent.setup();
    vi.mocked(reopenSession).mockResolvedValueOnce({
      ok: false,
      error: "LOCKED",
    });
    renderActions(
      createSession({
        status: "completed",
        completedAt: "2026-12-04T17:00:00Z",
        viewer: MEMBER_VIEWER,
      }),
    );

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Reopen session",
      }),
    );

    expect(reopenSession).toHaveBeenCalledWith({ sessionId: SESSION_ID });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session is locked for editing.",
      ),
    );
  });

  it("shows only the details on a locked session, to the owner too", async () => {
    const user = userEvent.setup();
    renderActions(
      createSession({
        status: "completed",
        completedAt: "2026-11-20T17:00:00Z",
        isEditable: false,
      }),
    );

    expect(getMenuItemNames(await openMenu(user))).toEqual(["Session details"]);
    await user.click(screen.getByRole("menuitem", { name: "Session details" }));

    expect(
      within(
        screen.getByRole("dialog", { name: "Session details" }),
      ).queryByRole("button", { name: /Actions for/ }),
    ).not.toBeInTheDocument();
  });

  it("shows only the details on a cancelled session", async () => {
    const user = userEvent.setup();
    renderActions(createSession({ status: "cancelled", isEditable: false }));

    expect(getMenuItemNames(await openMenu(user))).toEqual(["Session details"]);
    await user.click(screen.getByRole("menuitem", { name: "Session details" }));

    const sheet = screen.getByRole("dialog", { name: "Session details" });
    expect(within(sheet).getByText("Gym+ Ozas")).toBeInTheDocument();
    expect(
      within(sheet).queryByRole("button", { name: /Actions for/ }),
    ).not.toBeInTheDocument();
  });

  it("lets the owner remove a participant from the details, after confirming", async () => {
    const user = userEvent.setup();
    vi.mocked(removeSessionParticipant).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    renderActions();

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Session details",
      }),
    );
    const sheet = screen.getByRole("dialog", { name: "Session details" });
    // Only people still coming can be removed, never the organizer.
    expect(
      within(sheet).getAllByRole("button", { name: /Actions for/ }),
    ).toHaveLength(1);
    await user.click(
      within(sheet).getByRole("button", {
        name: "Actions for Jonas Petraitis",
      }),
    );
    await user.click(
      screen.getByRole("menuitem", { name: "Remove from session" }),
    );
    const dialog = screen.getByRole("alertdialog", {
      name: "Remove from session?",
    });
    expect(dialog).toHaveAccessibleDescription(
      "Jonas Petraitis won’t see Upper body anymore and can’t log sets in it. Sets they’ve already logged stay in their history.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Remove" }));

    expect(removeSessionParticipant).toHaveBeenCalledWith({
      sessionId: SESSION_ID,
      userId: "user_jonas",
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Jonas Petraitis removed from the session",
      ),
    );
  });

  it("has no remove buttons for a member", async () => {
    const user = userEvent.setup();
    renderActions(createSession({ viewer: MEMBER_VIEWER }));

    await user.click(
      within(await openMenu(user)).getByRole("menuitem", {
        name: "Session details",
      }),
    );

    expect(
      screen.queryByRole("button", { name: /Actions for/ }),
    ).not.toBeInTheDocument();
  });

  it("is translated to Lithuanian", async () => {
    const user = userEvent.setup();
    renderActions(createSession(), "lt");

    await user.click(
      screen.getByRole("button", { name: "Treniruotės veiksmai" }),
    );

    expect(getMenuItemNames(screen.getByRole("menu"))).toEqual([
      "Treniruotės informacija",
      "Redaguoti informaciją",
      "Pakviesti draugų",
      "Baigti treniruotę",
      "Atšaukti treniruotę",
    ]);
  });
});
