import { act, screen, within } from "@testing-library/react";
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
  volumeThisMonthKg: "4730.00",
  calendar: {
    firstDay: "2025-12-22",
    today: "2026-12-22",
    days: [
      {
        date: "2026-12-14",
        volumeKg: "4250.00",
        isMatch: true,
        sessions: [MONDAY],
      },
      {
        date: "2026-12-16",
        volumeKg: "0.00",
        isMatch: true,
        sessions: [MORNING, EVENING],
      },
      {
        date: "2026-12-22",
        volumeKg: "480.00",
        isMatch: true,
        sessions: [ACTIVE],
      },
    ],
  },
};

const LISTED: SessionListItem = {
  ...MONDAY,
  completedAt: "2026-12-14T17:00:00Z",
  companionNames: [],
  deletedCompanionCount: 0,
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
      tags={[]}
      exercises={[BENCH, PUSH_UP, CURL]}
      sessions={{ data: [LISTED] }}
      {...props}
    />,
    { locale },
  );
  return { user: userEvent.setup(), ...router };
};

const TAGS: ProgressOverviewPageProps["tags"] = [
  { slug: "barbell", label: "Barbell", category: "equipment" },
  { slug: "push", label: "Push", category: "movement" },
  { slug: "back", label: "Back", category: "muscle_group" },
  { slug: "chest", label: "Chest", category: "muscle_group" },
  { slug: "legs", label: "Legs", category: "muscle_group" },
];
const TAGGED_EXERCISES = [
  createExerciseOverview("Bench press", "80×8", {
    tags: [
      { slug: "barbell", label: "Barbell" },
      { slug: "chest", label: "Chest" },
    ],
  }),
  createExerciseOverview("Squat", "100×5", {
    tags: [
      { slug: "barbell", label: "Barbell" },
      { slug: "legs", label: "Legs" },
    ],
  }),
  createExerciseOverview("Push-up", "0×20", {
    isBodyweight: true,
    tags: [{ slug: "chest", label: "Chest" }],
  }),
  createExerciseOverview("Mystery move", "10×10"),
];

const renderTaggedPage = (props: Parameters<typeof renderPage>[0] = {}) =>
  renderPage({ tags: TAGS, exercises: TAGGED_EXERCISES, ...props });

const getTagButtons = () =>
  within(
    screen.getByRole("group", {
      name: "Filter: exercises with any of the chosen tags",
    }),
  ).getAllByRole("button");

const getExerciseNames = () =>
  getExerciseLinks().map(
    (link) => link.textContent.match(EXERCISE_NAME_REGEX)?.[0],
  );
// "Bench press" of "Bench press, 80 kg × 8, …".
const EXERCISE_NAME_REGEX = /^(Bench press|Squat|Push-up|Mystery move)/;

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
      await screen.findByRole("menuitemradio", { name: "Most improved" }),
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

  describe("the tag filter", () => {
    it("offers the tags of the reader's exercises, muscle groups first", () => {
      renderTaggedPage();

      expect(getTagButtons().map((button) => button.textContent)).toEqual([
        "Chest",
        "Legs",
        "Barbell",
      ]);
      for (const button of getTagButtons()) {
        expect(button).toHaveAttribute("aria-pressed", "false");
      }
      expect(getExerciseLinks()).toHaveLength(4);
      expect(screen.queryByText("Volume this month")).toBeNull();
    });

    it("shows the exercises with any chosen tag and their volume", () => {
      renderTaggedPage({ query: "?sort=name&tags=legs,chest" });

      expect(
        screen.getByRole("button", { name: "Legs", pressed: true }),
      ).toBeVisible();
      expect(
        screen.getByText("3 exercises tagged Chest or Legs"),
      ).toHaveAttribute("role", "status");
      expect(getExerciseNames()).toEqual(["Bench press", "Push-up", "Squat"]);
      expect(
        screen.getByText("Volume this month").parentElement,
      ).toHaveTextContent("4,730 kg");
      expect(
        screen.getByText(
          "Sessions, streak and records above are of all your training.",
        ),
      ).toBeVisible();
    });

    it("asks the server for the volumes and sessions, keeping the rest of the URL", async () => {
      const { user, get, replace } = renderTaggedPage({
        query: "?sort=name&tags=legs",
      });

      await user.click(screen.getByRole("button", { name: "Chest" }));
      expect(get).toHaveBeenLastCalledWith(
        "/en/progress?sort=name&tags=chest,legs",
        {},
        expect.objectContaining({
          replace: true,
          preserveState: true,
          preserveScroll: true,
          only: ["trainingOverview", "sessions"],
          reset: ["sessions"],
        }),
      );
      // The answer is still on its way: the list is filtered, the volume isn't.
      expect(getExerciseNames()).toEqual(["Bench press", "Push-up", "Squat"]);
      expect(screen.queryByText("4,730 kg")).toBeNull();

      await user.click(screen.getByRole("button", { name: "Legs" }));
      expect(get).toHaveBeenLastCalledWith(
        "/en/progress?sort=name&tags=chest",
        {},
        expect.anything(),
      );
      await user.click(screen.getByRole("tab", { name: "By session" }));
      expect(get).toHaveBeenLastCalledWith(
        "/en/progress?tab=sessions&sort=name&tags=chest",
        {},
        expect.anything(),
      );
      expect(replace).not.toHaveBeenCalled();
    });

    it("keeps the newest choice when it interrupts the one before", async () => {
      const { user, get } = renderTaggedPage();
      const finish = (visit: number, isInterrupted: boolean) =>
        act(() => {
          const options = get.mock.calls[visit]?.[2];
          options?.onFinish?.(
            // Inertia hands over the whole visit; the page reads only this.
            { interrupted: isInterrupted } as Parameters<
              NonNullable<typeof options.onFinish>
            >[0],
          );
        });

      await user.click(screen.getByRole("button", { name: "Legs" }));
      await user.click(screen.getByRole("button", { name: "Chest" }));
      finish(0, true);
      expect(getExerciseLinks()).toHaveLength(3);
      // As when it failed: back to what the URL says.
      finish(1, false);
      expect(getExerciseLinks()).toHaveLength(4);
    });

    it("clears back to everything and keeps the focus", async () => {
      const { user, get } = renderTaggedPage({ query: "?tags=legs" });

      await user.click(screen.getByRole("button", { name: "Clear filters" }));

      expect(get).toHaveBeenLastCalledWith(
        "/en/progress",
        {},
        expect.anything(),
      );
      expect(getExerciseLinks()).toHaveLength(4);
      expect(screen.getByRole("group", { name: /^Filter/ })).toHaveFocus();
    });

    it("offers a way back from tags the reader never trained", () => {
      renderTaggedPage({
        query: "?tags=back,nonsense",
        sessions: { data: [] },
      });

      expect(
        screen.getByRole("button", { name: "Back", pressed: true }),
      ).toBeVisible();
      expect(screen.getByText("No exercises tagged Back")).toBeVisible();
      expect(
        screen.getByText("You haven’t logged an exercise with these tags."),
      ).toBeVisible();
      expect(
        screen.getAllByRole("button", { name: "Clear filters" }),
      ).toHaveLength(2);
    });

    it("tells other training from matching days", () => {
      const [monday, wednesday, tuesday] = OVERVIEW.calendar.days;
      if (!monday || !wednesday || !tuesday) throw new Error("No days");
      renderTaggedPage({
        query: "?tab=sessions&tags=chest",
        sessions: { data: [] },
        trainingOverview: {
          ...OVERVIEW,
          calendar: {
            ...OVERVIEW.calendar,
            days: [
              monday,
              { ...wednesday, isMatch: false },
              { ...tuesday, volumeKg: "0.00" },
            ],
          },
        },
      });

      const heatmap = screen.getByRole("toolbar");
      for (const name of [
        "December 14, 2026, 1 session, 4,250 kg in matching exercises",
        "December 16, 2026, 2 sessions, no matching exercises",
        "December 22, 2026, 1 session, matching exercises without volume",
      ]) {
        expect(within(heatmap).getByLabelText(name)).toBeVisible();
      }
      expect(screen.getByText("2 of 3 training days")).toBeVisible();
      expect(screen.getByText("Other exercises only")).toBeVisible();
      expect(
        screen.getByText("No session has an exercise with these tags."),
      ).toBeVisible();
    });

    it("explains why bodyweight exercises have no volume, in Lithuanian", () => {
      renderPage({
        locale: "lt",
        query: "?tags=chest",
        tags: [{ slug: "chest", label: "Krūtinė", category: "muscle_group" }],
        exercises: TAGGED_EXERCISES.slice(2, 3),
      });

      expect(screen.getByText("1 pratimas su žyma Krūtinė")).toBeVisible();
      expect(
        screen.getByText(/^Serijos su kūno svoriu apimties neturi\./),
      ).toBeVisible();
    });
  });
});
