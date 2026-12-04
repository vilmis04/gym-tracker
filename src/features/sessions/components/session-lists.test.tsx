import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { SessionLists } from "./session-lists";
import { acceptSessionInvitation, declineSessionInvitation } from "../actions";

import type {
  SessionHistoryItem,
  SessionInvitation,
  SessionListsProps,
  SessionWithCompanions,
} from "../sessions.types";

vi.mock("../actions", () => ({
  loadSessionHistoryPage: vi.fn(),
  acceptSessionInvitation: vi.fn(),
  declineSessionInvitation: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));
vi.mock("@/lib/i18n/format/use-browser-time-zone", () => ({
  useBrowserTimeZone: () => "Europe/Vilnius",
}));

const createUser = (displayName: string) => ({
  id: `user_${displayName.replaceAll(" ", "")}`,
  displayName,
  avatarUrl: null,
});

// Tuesday 1 December 2026, 18:05 in Vilnius (UTC+2).
const ACTIVE: SessionWithCompanions = {
  id: "6a1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: null,
  status: "active",
  scheduledAt: "2026-12-01T16:05:00Z",
  startedAt: "2026-12-01T16:05:00Z",
  companions: {
    going: [createUser("Jonas Petraitis"), createUser("Ona")],
    invitedCount: 0,
  },
};

// Thursday 3 December 2026, 07:30.
const PLANNED: SessionWithCompanions = {
  id: "7b1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: "Leg day",
  status: "planned",
  scheduledAt: "2026-12-03T05:30:00Z",
  startedAt: null,
  companions: { going: [createUser("Rūta")], invitedCount: 1 },
};

const SOLO: SessionWithCompanions = {
  id: "8c1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: null,
  status: "planned",
  scheduledAt: "2026-12-05T08:00:00Z",
  startedAt: null,
  companions: { going: [], invitedCount: 2 },
};

// Friday 4 December 2026, 19:00.
const INVITATION: SessionInvitation = {
  id: "9d1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: "Upper body",
  status: "planned",
  scheduledAt: "2026-12-04T17:00:00Z",
  startedAt: null,
  invitedAt: "2026-11-30T10:00:00Z",
  inviterName: "Jonas Petraitis",
};

const createHistoryItem = (
  overrides: Partial<SessionHistoryItem> & Pick<SessionHistoryItem, "id">,
): SessionHistoryItem => ({
  title: null,
  status: "completed",
  scheduledAt: "2026-11-14T08:00:00Z",
  startedAt: "2026-11-14T08:00:00Z",
  happenedAt: "2026-11-14T08:00:00.123456+00:00",
  companions: { going: [], invitedCount: 0 },
  ...overrides,
});

const COMPLETED = createHistoryItem({
  id: "ae1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  title: "Pull day",
  companions: {
    going: [createUser("Jonas"), createUser("Ona"), createUser("Rūta")],
    invitedCount: 0,
  },
});

const CANCELLED = createHistoryItem({
  id: "bf1c2d3e-4f5a-4b6c-8d7e-9f0a1b2c3d4e",
  status: "cancelled",
  scheduledAt: "2026-10-30T16:00:00Z",
  startedAt: null,
  happenedAt: "2026-10-30T16:00:00+00:00",
});

const renderLists = ({
  initialTab = "upcoming",
  upcoming = [ACTIVE, PLANNED, SOLO],
  invitations = [INVITATION],
  history = { sessions: [COMPLETED, CANCELLED], nextCursor: null },
  locale = "en",
}: Partial<SessionListsProps> & { locale?: Locale } = {}) =>
  renderWithIntl(
    <SessionLists
      initialTab={initialTab}
      upcoming={upcoming}
      invitations={invitations}
      history={history}
    />,
    { locale },
  );

const getRows = () => within(screen.getByRole("tabpanel")).getAllByRole("link");

beforeEach(() => {
  window.history.replaceState(null, "", "/en/sessions");
});

afterEach(() => {
  vi.resetAllMocks();
});

describe("SessionLists", () => {
  it("shows the three tabs with the pending count in the Invitations label", () => {
    renderLists({ invitations: [INVITATION, { ...INVITATION, id: "other" }] });

    expect(
      screen
        .getAllByRole("tab")
        .map((tab) => [tab.textContent, tab.getAttribute("aria-selected")]),
    ).toEqual([
      ["Upcoming", "true"],
      ["Invitations · 2", "false"],
      ["History", "false"],
    ]);
    expect(screen.getByRole("tablist")).toHaveAccessibleName("Session lists");
  });

  it("has no count in the label without invitations", () => {
    renderLists({ invitations: [] });

    expect(screen.getByRole("tab", { name: "Invitations" })).toBeVisible();
  });

  it("opens the tab from the URL and puts the chosen tab in the URL", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/en/sessions?tab=history&x=1");
    renderLists({ initialTab: "history" });

    expect(screen.getByRole("tab", { name: "History" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Pull day");

    await user.click(screen.getByRole("tab", { name: "Invitations · 1" }));
    expect(window.location.search).toBe("?tab=invitations&x=1");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Upper body");

    await user.click(screen.getByRole("tab", { name: "Upcoming" }));
    expect(window.location.search).toBe("?x=1");
  });

  it("lists the active session first with Continue, then planned sessions, each linking to its page", () => {
    renderLists();

    const rows = getRows();
    expect(rows.map((row) => row.getAttribute("href"))).toEqual([
      `/en/sessions/${ACTIVE.id}`,
      `/en/sessions/${PLANNED.id}`,
      `/en/sessions/${SOLO.id}`,
    ]);
    expect(rows[0]).toHaveTextContent(
      "December 1, 2026Tue1Tuesday session18:05 · with Jonas and OnaContinue",
    );
    expect(rows[1]).toHaveTextContent(
      "Thu3Leg day07:30 · with Rūta · 1 invited",
    );
    expect(rows[1]).not.toHaveTextContent("Continue");
    expect(rows[2]).toHaveTextContent("Saturday session10:00 · 2 invited");
  });

  it("lists invitations with who invited, linking to the session, with Decline and Accept under the link", async () => {
    const user = userEvent.setup();
    renderLists();

    await user.click(screen.getByRole("tab", { name: "Invitations · 1" }));

    const [row, ...others] = getRows();
    expect(others).toEqual([]);
    expect(row).toHaveAttribute("href", `/en/sessions/${INVITATION.id}`);
    expect(row).toHaveTextContent("Upper body19:00 · Jonas invited you");
    expect(row).not.toHaveTextContent("Respond");
    const panel = screen.getByRole("tabpanel");
    const decline = within(panel).getByRole("button", {
      name: "Decline invitation to Upper body",
    });
    const accept = within(panel).getByRole("button", {
      name: "Accept invitation to Upper body",
    });
    // Next to the link, not inside it.
    expect(row).not.toContainElement(decline);
    expect(row).not.toContainElement(accept);
  });

  it.each([
    {
      answer: "Accept",
      action: acceptSessionInvitation,
      toast: "You joined Upper body",
    },
    {
      answer: "Decline",
      action: declineSessionInvitation,
      toast: "Invitation to Upper body declined",
    },
  ])(
    "$answer removes the invitation at once, lowers the count and confirms with a toast",
    async ({ answer, action, toast }) => {
      const user = userEvent.setup();
      let finishAction = (): void => undefined;
      vi.mocked(action).mockReturnValueOnce(
        new Promise((resolve) => {
          finishAction = () => resolve({ ok: true, data: undefined });
        }),
      );
      renderLists({ initialTab: "invitations" });

      await user.click(
        screen.getByRole("button", {
          name: `${answer} invitation to Upper body`,
        }),
      );

      expect(action).toHaveBeenCalledWith({ sessionId: INVITATION.id });
      expect(screen.getByRole("tab", { name: "Invitations" })).toBeVisible();
      expect(screen.getByRole("tabpanel")).toHaveTextContent(
        "No invitations right now.",
      );
      finishAction();
      await waitFor(() => expect(showToast).toHaveBeenCalledWith(toast));
    },
  );

  it("brings the invitation back with a toast when it changed meanwhile", async () => {
    const user = userEvent.setup();
    vi.mocked(acceptSessionInvitation).mockResolvedValueOnce({
      ok: false,
      error: "NOT_FOUND",
    });
    renderLists({ initialTab: "invitations" });

    await user.click(
      screen.getByRole("button", { name: "Accept invitation to Upper body" }),
    );

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This invitation has changed. The page is up to date now.",
      ),
    );
    expect(screen.getByRole("tab", { name: "Invitations · 1" })).toBeVisible();
    expect(getRows()).toHaveLength(1);
  });

  it("shows the translated error for other failures", async () => {
    const user = userEvent.setup();
    vi.mocked(declineSessionInvitation).mockResolvedValueOnce({
      ok: false,
      error: "UNKNOWN",
    });
    renderLists({ initialTab: "invitations" });

    await user.click(
      screen.getByRole("button", { name: "Decline invitation to Upper body" }),
    );

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Something went wrong. Please try again.",
      ),
    );
  });

  it("lists history by month, cancelled sessions muted with Cancelled", async () => {
    const user = userEvent.setup();
    renderLists();

    await user.click(screen.getByRole("tab", { name: "History" }));

    const panel = screen.getByRole("tabpanel");
    expect(
      within(panel)
        .getAllByRole("heading")
        .map((heading) => heading.textContent),
    ).toEqual(["November 2026", "October 2026"]);
    const [completed, cancelled] = getRows();
    expect(completed).toHaveTextContent(
      "Pull day10:00 · with Jonas, Ona and 1 other",
    );
    expect(completed).not.toHaveTextContent("Cancelled");
    expect(cancelled).toHaveTextContent("Friday session18:00 · SoloCancelled");
    expect(within(cancelled ?? panel).getByText("Friday session")).toHaveClass(
      "text-muted-foreground",
    );
  });

  it.each([
    {
      tab: "upcoming",
      message: "No upcoming sessions. Start one now or plan one for later.",
      action: "Start session",
      href: "/en/sessions/new",
    },
    {
      tab: "invitations",
      message:
        "No invitations right now. Sessions your gym buddies invite you to will appear here.",
      action: "See your buddies",
      href: "/en/buddies",
    },
    {
      tab: "history",
      message: "Sessions you complete will appear here.",
      action: "Start session",
      href: "/en/sessions/new",
    },
  ] as const)(
    "shows an empty state with an action on $tab",
    ({ tab, message, action, href }) => {
      renderLists({
        initialTab: tab,
        upcoming: [],
        invitations: [],
        history: { sessions: [], nextCursor: null },
      });

      const panel = screen.getByRole("tabpanel");
      expect(panel).toHaveTextContent(message);
      expect(within(panel).getByRole("link", { name: action })).toHaveAttribute(
        "href",
        href,
      );
    },
  );

  it("is translated to Lithuanian", async () => {
    const user = userEvent.setup();
    renderLists({ locale: "lt" });

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "Artėjančios",
      "Kvietimai · 1",
      "Istorija",
    ]);
    const [active, planned] = getRows();
    expect(active).toHaveTextContent(
      "Antradienio treniruotė18:05 · Kartu: Jonas ir OnaTęsti",
    );
    expect(planned).toHaveTextContent("07:30 · Kartu: Rūta · Pakviesta: 1");

    await user.click(screen.getByRole("tab", { name: "Kvietimai · 1" }));
    expect(getRows()[0]).toHaveTextContent("19:00 · Jonas kviečia");
    expect(
      screen.getByRole("button", { name: "Priimti kvietimą: Upper body" }),
    ).toHaveTextContent("Priimti");
    expect(
      screen.getByRole("button", { name: "Atmesti kvietimą: Upper body" }),
    ).toHaveTextContent("Atmesti");

    await user.click(screen.getByRole("tab", { name: "Istorija" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("2026 m. lapkritis");
    expect(getRows()[1]).toHaveTextContent("Be draugųAtšaukta");
  });
});
