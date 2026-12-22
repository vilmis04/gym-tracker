import { act, cleanup, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SessionListItem } from "@/features/sessions/sessions.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import HomePage from "@/pages/Home";
import type { HomePageProps } from "@/pages/pages.types";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

// Tuesday 22 December 2026, 12:42 UTC: 42 minutes into the active session.
const NOW = new Date("2026-12-22T12:42:00Z");

const ACTIVE: SessionListItem = {
  id: "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f",
  title: "Push day",
  status: "active",
  scheduledAt: "2026-12-22T12:00:00Z",
  startedAt: "2026-12-22T12:00:00Z",
  completedAt: null,
  companionNames: ["Jonas", "Ona"],
  deletedCompanionCount: 0,
  invitedCount: 0,
  invitedBy: null,
  results: null,
};

// Thursday 24 December 2026, 07:30 (the tests run in UTC).
const UP_NEXT: SessionListItem = {
  ...ACTIVE,
  id: "5e550000-0000-4000-8000-000000000002",
  title: "Leg day",
  status: "planned",
  scheduledAt: "2026-12-24T07:30:00Z",
  startedAt: null,
  companionNames: ["Rūta"],
  deletedCompanionCount: 0,
};

const renderHome = ({
  locale = "en",
  ...props
}: Partial<HomePageProps> & { locale?: Locale } = {}) => {
  stubInertiaPage({ url: `/${locale}/dashboard` });
  renderWithIntl(
    <HomePage
      activeSession={null}
      upNextSession={null}
      lastSession={null}
      trainingOverview={null}
      agenda={[]}
      pendingSessionInvitationCount={0}
      pendingBuddyRequestCount={0}
      onboarding={null}
      isInstallHintDue={false}
      {...props}
    />,
    { locale },
  );
};

describe("HomePage", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("puts the active session first, with Continue opening its page", () => {
    vi.useFakeTimers({
      now: NOW,
      toFake: ["Date", "setInterval", "clearInterval"],
    });
    renderHome({ activeSession: ACTIVE, upNextSession: UP_NEXT });

    const card = screen.getByRole("region", { name: "Push day" });
    expect(within(card).getByText("Active · 42 min")).toBeInTheDocument();
    expect(within(card).getByText("with Jonas and Ona")).toBeInTheDocument();
    const [firstLink] = screen.getAllByRole("link");
    expect(firstLink).toHaveAccessibleName("Continue");
    expect(firstLink).toHaveAttribute("href", `/en/sessions/${ACTIVE.id}`);
    expect(
      screen.queryByRole("link", { name: "Start session" }),
    ).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(21 * 60_000));
    expect(within(card).getByText("Active · 1 h 3 min")).toBeInTheDocument();
  });

  it.each([
    { locale: "en", label: "Start session" },
    { locale: "lt", label: "Pradėti treniruotę" },
  ] as const)(
    "offers Start session without an active session ($locale)",
    ({ locale, label }) => {
      renderHome({ locale });

      expect(screen.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        `/${locale}/sessions/new`,
      );
      expect(screen.queryByRole("region")).not.toBeInTheDocument();
    },
  );

  it.each([
    { locale: "en", heading: "Up next", details: "07:30 · with Rūta" },
    {
      locale: "lt",
      heading: "Kita treniruotė",
      details: "07:30 · kartu: Rūta",
    },
  ] as const)(
    "shows the next planned session with its time and who's coming ($locale)",
    ({ locale, heading, details }) => {
      vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
      renderHome({ locale, upNextSession: UP_NEXT });

      const section = screen.getByRole("region", { name: heading });
      const link = within(section).getByRole("link");
      expect(link).toHaveAttribute("href", `/${locale}/sessions/${UP_NEXT.id}`);
      expect(link).toHaveTextContent("Leg day");
      expect(link).toHaveTextContent(details);
    },
  );

  it("adds the numbers, the heatmap and the week's agenda on desktop only", () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const invitation: SessionListItem = {
      ...UP_NEXT,
      id: "invitation",
      title: "Upper body",
      scheduledAt: "2026-12-25T18:30:00Z",
      invitedBy: { id: "2", displayName: "Jonas", avatarUrl: null },
    };
    const props: Partial<HomePageProps> = {
      upNextSession: UP_NEXT,
      agenda: [UP_NEXT, invitation],
      trainingOverview: {
        sessionsThisMonth: 9,
        weeklyStreak: 6,
        recordsThisMonth: 4,
        volumeThisMonthKg: "0.00",
        calendar: { firstDay: "2025-12-22", today: "2026-12-22", days: [] },
      },
    };
    renderHome(props);
    expect(
      screen.queryByRole("region", { name: "Next 7 days" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Weekly streak")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Up next" })).toBeVisible();
    cleanup();

    const { matchMedia } = window;
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
      ...matchMedia(query),
      matches: query === "(min-width: 1024px)",
    }));
    renderHome(props);
    expect(screen.getByText("Weekly streak")).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Last 12 months" }),
    ).toBeVisible();
    const agenda = screen.getByRole("region", { name: "Next 7 days" });
    const [first, second] = within(agenda).getAllByRole("link");
    expect(first).toHaveTextContent("Leg day");
    expect(second).toHaveTextContent("Jonas invited you");
    // The agenda has it already.
    expect(
      screen.queryByRole("region", { name: "Up next" }),
    ).not.toBeInTheDocument();
    cleanup();

    renderHome({ ...props, agenda: [] });
    expect(screen.getByRole("link", { name: "Plan a session" })).toBeVisible();
    expect(screen.getByRole("region", { name: "Up next" })).toBeVisible();
  });

  it("links the last session to its summary, as History shows it", () => {
    renderHome({
      lastSession: {
        ...ACTIVE,
        status: "completed",
        completedAt: "2026-12-22T13:00:00Z",
        results: { exerciseCount: 5, recordCount: 1 },
      },
    });

    const section = screen.getByRole("region", { name: "Last session" });
    const link = within(section).getByRole("link");
    expect(link).toHaveAttribute("href", `/en/progress/session/${ACTIVE.id}`);
    expect(link).toHaveTextContent("5 exercises · with Jonas and Ona");
    expect(link).toHaveTextContent("1 PR");
  });

  it.each([
    {
      locale: "en",
      invitations: "2 session invitations",
      requests: "1 buddy request",
    },
    {
      locale: "lt",
      invitations: "2 kvietimai į treniruotę",
      requests: "1 draugystės kvietimas",
    },
  ] as const)(
    "links pending invitations and buddy requests to their pages ($locale)",
    ({ locale, invitations, requests }) => {
      renderHome({
        locale,
        pendingSessionInvitationCount: 2,
        pendingBuddyRequestCount: 1,
      });

      expect(screen.getByRole("link", { name: invitations })).toHaveAttribute(
        "href",
        `/${locale}/sessions?tab=invitations`,
      );
      expect(screen.getByRole("link", { name: requests })).toHaveAttribute(
        "href",
        `/${locale}/buddies`,
      );
    },
  );

  it("shows only what is relevant", () => {
    renderHome();

    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it.each([
    {
      locale: "en",
      title: "Get started",
      steps: [
        "Add a gym buddy",
        "Start your first session",
        "Log your first set",
      ],
    },
    {
      locale: "lt",
      title: "Pradėkite",
      steps: [
        "Pridėkite treniruočių draugą",
        "Pradėkite pirmąją treniruotę",
        "Užregistruokite pirmąją seriją",
      ],
    },
  ] as const)(
    "shows a new user the three steps, each opening its screen ($locale)",
    ({ locale, title, steps }) => {
      renderHome({
        locale,
        onboarding: {
          hasBuddy: false,
          hasStartedSession: false,
          hasLoggedSet: false,
        },
      });

      const card = screen.getByRole("region", { name: title });
      const hrefs = [
        `/${locale}/buddies?add=1`,
        `/${locale}/sessions/new`,
        `/${locale}/sessions/new`,
      ];
      expect(within(card).getAllByRole("link")).toHaveLength(steps.length);
      steps.forEach((step, index) => {
        expect(within(card).getByRole("link", { name: step })).toHaveAttribute(
          "href",
          hrefs[index],
        );
      });
    },
  );

  it("marks done steps and sends the session steps to the active session", () => {
    renderHome({
      activeSession: ACTIVE,
      onboarding: {
        hasBuddy: true,
        hasStartedSession: true,
        hasLoggedSet: false,
      },
    });

    const card = screen.getByRole("region", { name: "Get started" });
    expect(
      within(card).getByRole("link", { name: "Add a gym buddy, done" }),
    ).toHaveAttribute("href", "/en/buddies?add=1");
    expect(
      within(card).getByRole("link", {
        name: "Start your first session, done",
      }),
    ).toHaveAttribute("href", `/en/sessions/${ACTIVE.id}`);
    expect(
      within(card).getByRole("link", { name: "Log your first set" }),
    ).toHaveAttribute("href", `/en/sessions/${ACTIVE.id}`);
  });

  it("marks the set step done once the user has a logged set", () => {
    renderHome({
      activeSession: ACTIVE,
      onboarding: {
        hasBuddy: true,
        hasStartedSession: true,
        hasLoggedSet: true,
      },
    });

    const card = screen.getByRole("region", { name: "Get started" });
    expect(
      within(card).getByRole("link", { name: "Log your first set, done" }),
    ).toHaveAttribute("href", `/en/sessions/${ACTIVE.id}`);
  });
});
