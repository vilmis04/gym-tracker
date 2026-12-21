import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import SessionPage from "@/pages/Session";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { answerSessionInvitation, leaveSession } from "../session-actions";

import type { SessionPageProps, SessionParticipant } from "../sessions.types";

vi.mock("../session-actions", () => ({
  answerSessionInvitation: vi.fn(),
  leaveSession: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

const OWNER: SessionParticipant = {
  user: { id: "1", displayName: "Jonas", avatarUrl: null },
  role: "owner",
  inviteStatus: "accepted",
  respondedAt: "2026-12-18T10:00:00Z",
};

const INVITEE: SessionParticipant = {
  user: { id: "2", displayName: "Rūta", avatarUrl: null },
  role: "participant",
  inviteStatus: "invited",
  respondedAt: null,
};

const SESSION: SessionPageProps["session"] = {
  id: "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f",
  title: "Leg day",
  scheduledAt: "2026-12-22T12:00:00Z",
  startedAt: null,
  completedAt: null,
  status: "planned",
  location: null,
  participants: [OWNER, INVITEE],
};

const renderPage = ({
  session = SESSION,
  isOwner = false,
  inviteStatus = "invited",
  locale = "en",
}: Partial<SessionPageProps> & { locale?: Locale } = {}) => {
  const router = stubInertiaPage({ url: `/${locale}/sessions/${session.id}` });
  const user = userEvent.setup();
  renderWithIntl(
    <SessionPage
      session={session}
      isOwner={isOwner}
      inviteStatus={inviteStatus}
    />,
    { locale },
  );
  return { user, ...router };
};

const getBanner = (name: string) => screen.getByRole("region", { name });

describe("SessionPage for an invitee", () => {
  it.each([
    {
      locale: "en",
      banner: "Jonas invited you. Join?",
      decline: "Decline invitation to Leg day",
      accept: "Accept invitation to Leg day",
    },
    {
      locale: "lt",
      banner: "Jonas jus pakvietė. Prisijungsite?",
      decline: "Atmesti kvietimą: Leg day",
      accept: "Priimti kvietimą: Leg day",
    },
  ] as const)(
    "previews the session under the invitation banner in $locale",
    ({ locale, banner, decline, accept }) => {
      renderPage({ locale });

      const region = getBanner(banner);
      expect(
        within(region).getByRole("button", { name: decline }),
      ).toBeVisible();
      expect(
        within(region).getByRole("button", { name: accept }),
      ).toBeVisible();
      // Read-only: no session actions for an invitee.
      expect(
        screen.queryByRole("button", { name: /actions|veiksmai/ }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "Leg day",
      );
    },
  );

  it("joins on Accept and shows the member's view", async () => {
    vi.mocked(answerSessionInvitation).mockResolvedValue({
      ok: true,
      data: undefined,
    });
    const { user, reload, visit } = renderPage();

    await user.click(
      screen.getByRole("button", { name: "Accept invitation to Leg day" }),
    );

    expect(answerSessionInvitation).toHaveBeenCalledWith({
      sessionId: SESSION.id,
      answer: "accept",
    });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("You joined Leg day."),
    );
    expect(reload).toHaveBeenCalled();
    expect(visit).not.toHaveBeenCalled();
  });

  it("goes back to the invitations on Decline", async () => {
    vi.mocked(answerSessionInvitation).mockResolvedValue({
      ok: true,
      data: undefined,
    });
    const { user, visit } = renderPage({ locale: "lt" });

    await user.click(
      screen.getByRole("button", { name: "Atmesti kvietimą: Leg day" }),
    );

    await waitFor(() =>
      expect(visit).toHaveBeenCalledWith("/lt/sessions?tab=invitations", {
        replace: true,
      }),
    );
    expect(showToast).toHaveBeenCalledWith("Kvietimas atmestas.");
  });

  it("says why when the session closed meanwhile and reloads", async () => {
    vi.mocked(answerSessionInvitation).mockResolvedValue({
      ok: false,
      error: "CONFLICT",
    });
    const { user, reload, visit } = renderPage();

    await user.click(
      screen.getByRole("button", { name: "Accept invitation to Leg day" }),
    );

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session has already ended or was cancelled.",
      ),
    );
    expect(reload).toHaveBeenCalled();
    expect(visit).not.toHaveBeenCalled();
  });

  it("offers no answer once the session is over", () => {
    renderPage({ session: { ...SESSION, status: "cancelled" } });

    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /invitation/ }),
    ).not.toBeInTheDocument();
  });
});

describe("SessionPage for a participant who joined", () => {
  const JOINED = {
    ...SESSION,
    participants: [OWNER, { ...INVITEE, inviteStatus: "accepted" }],
  } as const satisfies SessionPageProps["session"];

  it("leaves after confirming and goes to the Sessions page", async () => {
    vi.mocked(leaveSession).mockResolvedValue({ ok: true, data: undefined });
    const { user, visit } = renderPage({
      session: JOINED,
      inviteStatus: "accepted",
    });

    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Session actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Leave session" }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Leave this session?",
    });
    expect(dialog).toHaveTextContent(
      "You won’t see Leg day any more. Sets you’ve already logged stay in your history.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Leave" }));

    await waitFor(() =>
      expect(leaveSession).toHaveBeenCalledWith({ sessionId: SESSION.id }),
    );
    await waitFor(() =>
      expect(visit).toHaveBeenCalledWith("/en/sessions", { replace: true }),
    );
    expect(showToast).toHaveBeenCalledWith("You left Leg day.");
  });

  it("stays when the confirmation is cancelled, focus back on ⋯", async () => {
    const { user } = renderPage({
      session: JOINED,
      inviteStatus: "accepted",
      locale: "lt",
    });

    const menuButton = screen.getByRole("button", {
      name: "Treniruotės veiksmai",
    });
    await user.click(menuButton);
    await user.click(
      await screen.findByRole("menuitem", { name: "Palikti treniruotę" }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Palikti šią treniruotę?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Atšaukti" }));

    await waitFor(() => expect(menuButton).toHaveFocus());
    expect(leaveSession).not.toHaveBeenCalled();
  });

  it("says why when leaving fails and stays", async () => {
    vi.mocked(leaveSession).mockResolvedValue({ ok: false, error: "UNKNOWN" });
    const { user, visit, reload } = renderPage({
      session: JOINED,
      inviteStatus: "accepted",
    });

    await user.click(screen.getByRole("button", { name: "Session actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: "Leave session" }),
    );
    await user.click(await screen.findByRole("button", { name: "Leave" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Something went wrong. Please try again.",
      ),
    );
    expect(visit).not.toHaveBeenCalled();
    expect(reload).toHaveBeenCalled();
  });
});

describe("SessionPage for the owner", () => {
  it("shows where each participant stands and offers no Leave", () => {
    renderPage({
      isOwner: true,
      inviteStatus: "accepted",
      session: {
        ...SESSION,
        participants: [
          OWNER,
          { ...INVITEE, inviteStatus: "declined" },
          {
            user: { id: "3", displayName: "Ona", avatarUrl: null },
            role: "participant",
            inviteStatus: "left",
            respondedAt: "2026-12-18T11:00:00Z",
          },
          {
            user: { id: "4", displayName: "Petras", avatarUrl: null },
            role: "participant",
            inviteStatus: "accepted",
            respondedAt: "2026-12-18T11:00:00Z",
          },
        ],
      },
    });

    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      "JJonasOrganizer",
      "RRūtaDeclined",
      "OOnaLeft",
      "PPetrasJoined",
    ]);
    expect(
      screen.queryByRole("button", { name: "Session actions" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });
});
