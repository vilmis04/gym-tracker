import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { SessionListItem } from "@/features/sessions/sessions.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import ProgressOverviewPage from "@/pages/Progress";
import { createExerciseOverview } from "@tests/helpers/exercise-overview";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import type {
  ActivitySession,
  ProgressOverviewPageProps,
  TrainingOverview,
} from "../progress.types";

const createSession = (id: string, startedAt: string): ActivitySession => ({
  id,
  title: `Session ${id}`,
  status: "completed",
  scheduledAt: startedAt,
  startedAt,
});

const MONDAY = createSession("monday", "2026-12-14T16:00:00Z");
const MORNING = createSession("morning", "2026-12-16T06:30:00Z");
const EVENING = createSession("evening", "2026-12-16T17:00:00Z");
const ACTIVE: ActivitySession = {
  ...createSession("active", "2026-12-22T10:00:00Z"),
  status: "active",
};

const OVERVIEW: TrainingOverview = {
  sessionsThisMonth: 4,
  weeklyStreak: 6,
  recordsThisMonth: 3,
  calendar: {
    firstDay: "2025-12-22",
    today: "2026-12-22",
    days: [
      { date: "2026-12-14", volumeKg: "4250.00", sessions: [MONDAY] },
      { date: "2026-12-16", volumeKg: "0.00", sessions: [MORNING, EVENING] },
      { date: "2026-12-22", volumeKg: "480.00", sessions: [ACTIVE] },
    ],
  },
};

const LISTED: SessionListItem = {
  ...MONDAY,
  completedAt: "2026-12-14T17:00:00Z",
  companionNames: [],
  invitedCount: 0,
  invitedBy: null,
  results: { exerciseCount: 5, recordCount: 2 },
};

const BENCH = createExerciseOverview("Bench press", "75×8 80×8 82.5×8", {
  machineName: "Barbell",
});
const PUSH_UP = createExerciseOverview("Push-up", "0×20 0×15", {
  isBodyweight: true,
  lastDoneAt: "2025-12-10T12:00:00Z",
});
const CURL = createExerciseOverview("Curl", "12×10");

const renderPage = ({
  query = "",
  locale = "en",
  ...props
}: Partial<ProgressOverviewPageProps> & {
  query?: string;
  locale?: Locale;
} = {}) => {
  const router = stubInertiaPage({ url: `/${locale}/progress${query}` });
  renderWithIntl(
    <ProgressOverviewPage
      trainingOverview={OVERVIEW}
      exercises={[BENCH, PUSH_UP, CURL]}
      sessions={{ data: [LISTED] }}
      {...props}
    />,
    { locale },
  );
  return { user: userEvent.setup(), ...router };
};

const getExerciseLinks = () =>
  within(
    screen.getByRole("list", { name: "Exercises you’ve logged" }),
  ).getAllByRole("link");

describe("ProgressOverviewPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      now: new Date("2026-12-22T12:00:00Z"),
      toFake: ["Date"],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    {
      locale: "en",
      name: "Your training",
      numbers: [
        "Sessions this month4",
        "Weekly streak6 weeks",
        "Records this month3",
      ],
    },
    {
      locale: "lt",
      name: "Jūsų treniruotės",
      numbers: [
        "Treniruotės šį mėnesį4",
        "Be pertraukos6 savaitės",
        "Rekordai šį mėnesį3",
      ],
    },
  ] as const)(
    "starts with the month's numbers in $locale",
    ({ locale, name, numbers }) => {
      renderPage({ locale });

      const section = screen.getByRole("region", { name });
      for (const text of numbers) expect(section).toHaveTextContent(text);
    },
  );

  it("lists each exercise with its latest top set, date and trend", () => {
    renderPage();

    const [bench, pushUp, curl] = getExerciseLinks();
    expect(bench).toHaveAccessibleName(
      "Bench press,Barbell,82.5 kg × 8,December 18,Up +10% over the last 3 sessions",
    );
    expect(bench).toHaveAttribute(
      "href",
      `/en/progress/exercise/Bench%20press`,
    );
    expect(pushUp).toHaveTextContent("15 reps, December 10, 2025");
    expect(pushUp).toHaveTextContent("Down -25% over the last 2 sessions");
    expect(curl).not.toHaveTextContent("over the last");
    expect(
      screen.getByRole("link", { name: "Browse exercises" }),
    ).toHaveAttribute("href", "/en/exercises");
  });

  it("keeps the tab and the order in the URL without asking the server", async () => {
    const { user, replace, visit } = renderPage({ query: "?sort=name" });

    expect(getExerciseLinks().map((link) => link.textContent)).toEqual([
      expect.stringContaining("Bench press"),
      expect.stringContaining("Curl"),
      expect.stringContaining("Push-up"),
    ]);
    await user.click(screen.getByRole("button", { name: "Sort by: Name" }));
    await user.click(
      screen.getByRole("menuitemradio", { name: "Most improved" }),
    );
    expect(replace).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/en/progress?sort=most_improved" }),
    );
    await user.click(screen.getByRole("tab", { name: "By session" }));
    expect(replace).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/en/progress?tab=sessions&sort=name" }),
    );
    expect(visit).not.toHaveBeenCalled();
  });

  it("opens every training day's session, or a list of several", async () => {
    const { user } = renderPage({ query: "?tab=sessions" });
    const heatmap = screen.getByRole("toolbar", { name: /^Training days/ });

    expect(
      within(heatmap).getByRole("link", {
        name: "December 14, 2026, 1 session, 4,250 kg volume",
      }),
    ).toHaveAttribute("href", "/en/progress/session/monday");
    // Still active: its page, where it goes on.
    expect(
      within(heatmap).getByRole("link", { name: /^December 22, 2026/ }),
    ).toHaveAttribute("href", "/en/sessions/active");
    expect(within(heatmap).getAllByRole("link")).toHaveLength(2);

    await user.click(
      within(heatmap).getByRole("button", {
        name: "December 16, 2026, 2 sessions",
      }),
    );
    const list = screen.getByRole("dialog", { name: "December 16, 2026" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => [link.getAttribute("href"), link.textContent]),
    ).toEqual([
      ["/en/progress/session/morning", "Session morning06:30"],
      ["/en/progress/session/evening", "Session evening17:00"],
    ]);
  });

  it("is one tab stop, with the arrow keys between training days", async () => {
    const { user } = renderPage({ query: "?tab=sessions" });
    const getMark = (name: RegExp) =>
      within(screen.getByRole("toolbar")).getByLabelText(name);

    screen.getByRole("tab", { name: "By session" }).focus();
    await user.tab();
    await user.tab();
    expect(getMark(/^December 22/)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(getMark(/^December 22/)).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(getMark(/^December 16/)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(getMark(/^December 14/)).toHaveFocus();
    await user.tab();
    expect(
      within(screen.getByRole("list", { name: "Past sessions" })).getByRole(
        "link",
      ),
    ).toHaveFocus();
    expect(
      screen.getByRole("link", { name: /5 exercises · solo.*2 PR/ }),
    ).toHaveAttribute("href", "/en/progress/session/monday");
  });

  it("describes a square under the pointer, also one without a session", async () => {
    const { user } = renderPage({ query: "?tab=sessions" });

    await user.hover(
      screen.getByRole("link", { name: /^December 14, 2026, 1/ }),
    );
    expect(screen.getByText("1 session, 4,250 kg volume")).toBeVisible();
    const emptyDay = document.querySelector('[data-date="2026-12-15"]');
    if (emptyDay === null) throw new Error("No square for December 15");
    await user.hover(emptyDay);
    expect(screen.getByText("December 15, 2026")).toBeVisible();
    expect(
      screen.queryByText("1 session, 4,250 kg volume"),
    ).not.toBeInTheDocument();
  });

  it("invites a new user to start a session", () => {
    renderPage({
      trainingOverview: null,
      exercises: [],
      sessions: { data: [] },
    });

    expect(
      screen.getByText(
        "Your progress will appear here once you start training.",
      ),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Start session" })).toHaveAttribute(
      "href",
      "/en/sessions/new",
    );
    expect(
      screen.getByRole("link", { name: "Browse exercises" }),
    ).toBeVisible();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
  });

  it("says what is missing when no session has sets yet", () => {
    renderPage({ exercises: [] });

    expect(
      screen.getByText(
        "Log sets in a session to see each exercise’s progress here.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("button", { name: /^Sort by/ })).toBeNull();
  });
});
