import { usePage } from "@inertiajs/react";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { Locale } from "@/lib/i18n/i18n.types";
import type { Result } from "@/lib/result";
import SessionsPage from "@/pages/Sessions";
import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { answerSessionInvitation } from "../session-actions";

import type {
  SessionListItem,
  SessionsPageProps,
  SessionsTab,
} from "../sessions.types";

vi.mock("../session-actions", () => ({ answerSessionInvitation: vi.fn() }));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));

// Friday 18 December 2026, 12:00 in Vilnius (UTC+2).
const NOW = new Date("2026-12-18T10:00:00Z");

const ACTIVE: SessionListItem = {
  id: "1a2b3c4d-0000-4000-8000-000000000001",
  title: null,
  status: "active",
  scheduledAt: "2026-12-18T09:00:00Z",
  startedAt: "2026-12-18T09:05:00Z",
  completedAt: null,
  companionNames: ["Jonas", "Ona"],
  deletedCompanionCount: 0,
  invitedCount: 0,
  invitedBy: null,
  results: null,
};

const PLANNED: SessionListItem = {
  id: "1a2b3c4d-0000-4000-8000-000000000002",
  title: "Leg day",
  status: "planned",
  // Saturday 19 December, 07:30 in Vilnius.
  scheduledAt: "2026-12-19T05:30:00Z",
  startedAt: null,
  completedAt: null,
  companionNames: [],
  deletedCompanionCount: 0,
  invitedCount: 2,
  invitedBy: null,
  results: null,
};

const INVITATION: SessionListItem = {
  id: "1a2b3c4d-0000-4000-8000-000000000003",
  title: "Upper body",
  status: "planned",
  // Monday 21 December, 18:00 in Vilnius.
  scheduledAt: "2026-12-21T16:00:00Z",
  startedAt: null,
  completedAt: null,
  companionNames: ["Jonas"],
  deletedCompanionCount: 0,
  invitedCount: 1,
  invitedBy: { id: "7", displayName: "Jonas", avatarUrl: null },
  results: null,
};

const COMPLETED: SessionListItem = {
  id: "1a2b3c4d-0000-4000-8000-000000000004",
  title: null,
  status: "completed",
  scheduledAt: "2026-12-15T15:00:00Z",
  // Tuesday 15 December, 18:05 in Vilnius.
  startedAt: "2026-12-15T16:05:00Z",
  completedAt: "2026-12-15T17:00:00Z",
  companionNames: ["Jonas", "Ona", "Rūta", "Petras"],
  deletedCompanionCount: 0,
  invitedCount: 0,
  invitedBy: null,
  results: null,
};

const CANCELLED: SessionListItem = {
  ...PLANNED,
  id: "1a2b3c4d-0000-4000-8000-000000000005",
  title: "Pull day",
  status: "cancelled",
  // Thursday 10 December, 07:30 in Vilnius.
  scheduledAt: "2026-12-10T05:30:00Z",
  invitedCount: 0,
};

const stubBrowserTimeZone = (timeZone: string) => {
  const resolveOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockImplementation(
    function (this: Intl.DateTimeFormat) {
      return { ...resolveOptions.call(this), timeZone };
    },
  );
};

describe("SessionsPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    stubBrowserTimeZone("Europe/Vilnius");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const renderPage = ({
    locale = "en",
    tab = "upcoming",
    upcoming = [ACTIVE, PLANNED],
    invitations = [INVITATION, { ...INVITATION, id: "other", title: "Run" }],
    history = [CANCELLED, COMPLETED],
    hasMoreHistory = false,
  }: Partial<Omit<SessionsPageProps, "history">> & {
    locale?: Locale;
    history?: SessionListItem[];
    hasMoreHistory?: boolean;
  } = {}) => {
    const router = stubInertiaPage({ url: `/${locale}/sessions` });
    if (hasMoreHistory) {
      vi.mocked(usePage).mockReturnValue({
        ...createPage({ url: `/${locale}/sessions` }),
        scrollProps: {
          history: {
            pageName: "cursor",
            previousPage: null,
            nextPage: "next-cursor",
            currentPage: 1,
            reset: false,
          },
        },
      });
    }
    const page = (openTab: SessionsTab) => (
      <SessionsPage
        tab={openTab}
        upcoming={upcoming}
        invitations={invitations}
        history={{ data: history }}
      />
    );
    const { rerender } = renderWithIntl(page(tab), { locale });
    return {
      ...router,
      showTab: (openTab: SessionsTab) => rerender(page(openTab)),
    };
  };

  it.each([
    {
      locale: "en",
      tabs: ["Upcoming", "Invitations · 2", "History"],
      active: "Today 18 Friday session 11:05 · with Jonas and Ona Continue",
      planned: "Sat 19 Leg day 07:30 · 2 invited",
    },
    {
      locale: "lt",
      tabs: ["Artėjančios", "Kvietimai · 2", "Istorija"],
      active:
        "Šiandien 18 Penktadienio treniruotė 11:05 · kartu: Jonas ir Ona Tęsti",
      planned: "št 19 Leg day 07:30 · 2 pakviesti",
    },
  ] as const)(
    "pins the active session with Continue, then planned ones, in $locale",
    ({ locale, tabs, active, planned }) => {
      renderPage({ locale });

      expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(
        tabs,
      );
      const rows = within(screen.getByRole("tabpanel")).getAllByRole("link");
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveAttribute(
        "href",
        `/${locale}/sessions/${ACTIVE.id}`,
      );
      expect(visibleText(rows[0])).toBe(active);
      expect(visibleText(rows[1])).toBe(planned);
      expect(rows[1]).toHaveAttribute(
        "href",
        `/${locale}/sessions/${PLANNED.id}`,
      );
    },
  );

  it("names the row with the long date for screen readers", () => {
    renderPage();

    expect(
      screen.getByRole("link", { name: /^December 19, 2026,\s*Leg day/ }),
    ).toBeVisible();
  });

  it("counts exactly the listed invitations in the tab label", () => {
    renderPage({ invitations: [INVITATION] });
    expect(screen.getByRole("tab", { name: "Invitations · 1" })).toBeVisible();
  });

  it("shows no count without invitations", () => {
    renderPage({ invitations: [] });
    expect(screen.getByRole("tab", { name: "Invitations" })).toBeVisible();
  });

  it("lists invitations with who invited, Decline and Accept beside the link", () => {
    renderPage({ tab: "invitations" });

    const list = screen.getByRole("list", { name: "Session invitations" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    const link = within(rows[0] ?? list).getByRole("link");
    expect(visibleText(link)).toBe(
      "Mon 21 Upper body 18:00 · Jonas invited you",
    );
    expect(link).toHaveAttribute("href", `/en/sessions/${INVITATION.id}`);
    // Beside the link, never inside it.
    expect(within(link).queryByRole("button")).not.toBeInTheDocument();
    expect(
      within(rows[0] ?? list).getByRole("button", {
        name: "Decline invitation to Upper body",
      }),
    ).toHaveTextContent("Decline");
    expect(
      within(rows[0] ?? list).getByRole("button", {
        name: "Accept invitation to Upper body",
      }),
    ).toHaveTextContent("Accept");
  });

  it("names the answer buttons in Lithuanian", () => {
    renderPage({ locale: "lt", tab: "invitations" });

    expect(
      screen.getByRole("button", { name: "Priimti kvietimą: Upper body" }),
    ).toHaveTextContent("Priimti");
    expect(
      screen.getByRole("button", { name: "Atmesti kvietimą: Upper body" }),
    ).toHaveTextContent("Atmesti");
  });

  it.each([
    { answer: "accept", button: "Accept", toast: "You joined Upper body." },
    { answer: "decline", button: "Decline", toast: "Invitation declined." },
  ] as const)(
    "takes the row away at once on $answer, then reloads the lists",
    async ({ answer, button, toast }) => {
      const user = userEvent.setup();
      const respond = deferAnswer();
      const { reload } = renderPage({ tab: "invitations" });

      await user.click(
        screen.getByRole("button", {
          name: `${button} invitation to Upper body`,
        }),
      );

      expect(answerSessionInvitation).toHaveBeenCalledWith({
        sessionId: INVITATION.id,
        answer,
      });
      expect(screen.queryByText("Upper body")).not.toBeInTheDocument();
      // The count follows the list.
      expect(
        screen.getByRole("tab", { name: "Invitations · 1" }),
      ).toBeVisible();
      // Focus doesn't fall back to the page when the row goes away.
      expect(screen.getByRole("tabpanel")).toHaveFocus();
      respond({ ok: true, data: undefined });
      await waitFor(() => expect(showToast).toHaveBeenCalledWith(toast));
      expect(reload).toHaveBeenCalledWith(
        expect.objectContaining({ only: ["upcoming", "invitations"] }),
      );
    },
  );

  it.each([
    {
      error: "CONFLICT",
      toast: "This session has already ended or was cancelled.",
    },
    { error: "NOT_FOUND", toast: "This invitation is no longer open." },
    { error: "UNKNOWN", toast: "Something went wrong. Please try again." },
  ] as const)(
    "brings the row back with a toast on $error",
    async ({ error, toast }) => {
      const user = userEvent.setup();
      vi.mocked(answerSessionInvitation).mockResolvedValue({
        ok: false,
        error,
      });
      renderPage({ tab: "invitations" });

      await user.click(
        screen.getByRole("button", { name: "Accept invitation to Upper body" }),
      );

      await waitFor(() => expect(showToast).toHaveBeenCalledWith(toast));
      // useOptimistic reverts only once the transition has ended, in a
      // render after the toast: wait for it (this raced under load).
      expect(await screen.findByText("Upper body")).toBeVisible();
      expect(
        screen.getByRole("tab", { name: "Invitations · 2" }),
      ).toBeVisible();
    },
  );

  it("lists history newest first, cancelled sessions muted", () => {
    renderPage({ tab: "history", history: [COMPLETED, CANCELLED] });

    const rows = within(
      screen.getByRole("list", { name: "Past sessions" }),
    ).getAllByRole("link");
    expect(visibleText(rows[0])).toBe(
      "Tue 15 Tuesday session 18:05 · with Jonas, Ona, and 2 more",
    );
    expect(visibleText(rows[1])).toBe("Thu 10 Pull day 07:30 · solo Cancelled");
    expect(screen.getByText("Pull day")).toHaveClass("text-muted-foreground");
    expect(screen.getByRole("status")).toHaveTextContent("2 sessions shown");
    expect(
      screen.queryByRole("button", { name: "Load more" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { locale: "en", details: "5 exercises · with Jonas", label: "2 PR" },
    { locale: "lt", details: "5 pratimai · kartu: Jonas", label: "2 PR" },
  ] as const)(
    "shows what the reader did and links to its summary in $locale",
    ({ locale, details, label }) => {
      renderPage({
        locale,
        tab: "history",
        history: [
          {
            ...COMPLETED,
            companionNames: ["Jonas"],
            results: { exerciseCount: 5, recordCount: 2 },
          },
          {
            ...CANCELLED,
            results: { exerciseCount: 1, recordCount: 0 },
          },
        ],
      });

      const [completed, cancelled] = within(
        screen.getByRole("tabpanel"),
      ).getAllByRole("link");
      expect(visibleText(completed)).toMatch(
        new RegExp(`${details} ${label}$`),
      );
      expect(completed).toHaveAttribute(
        "href",
        `/${locale}/progress/session/${COMPLETED.id}`,
      );
      expect(cancelled).toHaveAttribute(
        "href",
        `/${locale}/sessions/${CANCELLED.id}`,
      );
    },
  );

  it("counts companions who deleted their account", () => {
    renderPage({
      tab: "history",
      history: [
        { ...COMPLETED, companionNames: ["Jonas"], deletedCompanionCount: 1 },
        { ...COMPLETED, id: CANCELLED.id, deletedCompanionCount: 2 },
      ],
    });

    const rows = within(
      screen.getByRole("list", { name: "Past sessions" }),
    ).getAllByRole("link");
    expect(visibleText(rows[0])).toContain("with Jonas and Deleted user");
    expect(visibleText(rows[1])).toContain("with Jonas, Ona, and 4 more");
  });

  it("offers Load more while older sessions follow", async () => {
    renderPage({ tab: "history", hasMoreHistory: true });
    expect(screen.getByRole("button", { name: "Load more" })).toBeVisible();
  });

  it("keeps the open tab in the URL without a request", async () => {
    const user = userEvent.setup();
    const { replace, visit, get } = renderPage();

    await user.click(screen.getByRole("tab", { name: "History" }));

    // Radix reports the choice on press and on focus; the page's tab prop
    // (unchanged here) is what settles it.
    const [visitOptions] = replace.mock.lastCall ?? [];
    if (visitOptions === undefined) throw new Error("no client visit");
    expect(visitOptions).toMatchObject({
      url: "/en/sessions?tab=history",
      preserveState: true,
      preserveScroll: true,
    });
    const nextProps =
      typeof visitOptions.props === "function"
        ? visitOptions.props({ tab: "upcoming", other: 1 }, {})
        : visitOptions.props;
    expect(nextProps).toEqual({ tab: "history", other: 1 });
    expect(visit).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    {
      locale: "en",
      tab: "upcoming",
      message: "No upcoming sessions. Start one now or plan one for later.",
      action: "New session",
      href: "/en/sessions/new",
    },
    {
      locale: "lt",
      tab: "upcoming",
      message:
        "Artėjančių treniruočių nėra. Pradėkite dabar arba suplanuokite vėlesnei.",
      action: "Nauja treniruotė",
      href: "/lt/sessions/new",
    },
    {
      locale: "en",
      tab: "invitations",
      message:
        "No invitations right now. When a buddy invites you to a session, it shows up here.",
      action: "Find buddies",
      href: "/en/buddies",
    },
    {
      locale: "lt",
      tab: "invitations",
      message:
        "Kvietimų kol kas nėra. Kai draugas pakvies į treniruotę, kvietimą matysite čia.",
      action: "Rasti draugų",
      href: "/lt/buddies",
    },
    {
      locale: "en",
      tab: "history",
      message: "Sessions you finish will show up here.",
      action: "Start session",
      href: "/en/sessions/new",
    },
    {
      locale: "lt",
      tab: "history",
      message: "Čia matysite baigtas treniruotes.",
      action: "Pradėti treniruotę",
      href: "/lt/sessions/new",
    },
  ] as const)(
    "shows the empty $tab tab in $locale with its next step",
    ({ locale, tab, message, action, href }) => {
      renderPage({ locale, tab, upcoming: [], invitations: [], history: [] });

      const panel = screen.getByRole("tabpanel");
      expect(within(panel).getByText(message)).toBeVisible();
      expect(within(panel).getByRole("link", { name: action })).toHaveAttribute(
        "href",
        href,
      );
    },
  );
});

/** An answer that arrives when the test says so. */
const deferAnswer = () => {
  let resolveAnswer = (_result: Result<undefined>) => {};
  vi.mocked(answerSessionInvitation).mockReturnValue(
    new Promise((resolve) => {
      resolveAnswer = resolve;
    }),
  );
  return (result: Result<undefined>) => resolveAnswer(result);
};

/** A row's text as seen: without the screen-reader-only parts. */
const visibleText = (element: HTMLElement | undefined) => {
  const copy = element?.cloneNode(true);
  if (!(copy instanceof HTMLElement)) throw new Error("not an element");
  const hiddenParts = copy.querySelectorAll(".sr-only, .text-\\[0px\\]");
  for (const hidden of hiddenParts) hidden.remove();
  return Array.from(copy.querySelectorAll("span:not(:has(span))"))
    .map((span) => span.textContent)
    .join(" ");
};
