import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import ExerciseProgressPage from "@/pages/ExerciseProgress";
import { createExerciseAttempt } from "@tests/helpers/exercise-attempt";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import type { ExerciseAttempt } from "../progress.types";

const createExercise = (id: string, name: string): ExerciseSummary => ({
  id,
  name,
  displayName: name,
  machineId: null,
  machineName: null,
  tags: [],
});

const BENCH = {
  ...createExercise("bench", "Bench press"),
  machineName: "Barbell",
};
const PULL_UP = createExercise("pull-up", "Pull-up");

const OLD = createExerciseAttempt({
  sets: "50×8",
  sessionDate: "2026-01-10T12:00:00Z",
});
const FIRST = createExerciseAttempt({
  sets: "72.5×8 70×8",
  sessionDate: "2026-10-01T12:00:00Z",
});
const RECORD = createExerciseAttempt({
  sets: "85×6",
  sessionDate: "2026-11-01T12:00:00Z",
  records: ["weight", "estimated_one_rep_max"],
});
const LATEST = createExerciseAttempt({
  sets: "82.5×8 82.5×8",
  sessionDate: "2026-12-18T12:00:00Z",
  canOpenSession: false,
});
const HISTORY = [OLD, FIRST, RECORD, LATEST];

const renderPage = ({
  attempts = HISTORY,
  query = "",
  locale = "en",
}: {
  attempts?: readonly ExerciseAttempt[];
  query?: string;
  locale?: Locale;
} = {}) => {
  const router = stubInertiaPage({
    url: `/${locale}/progress/exercise/bench${query}`,
  });
  renderWithIntl(
    <ExerciseProgressPage
      exercise={BENCH}
      loggedExercises={[BENCH, PULL_UP]}
      attempts={attempts}
    />,
    { locale },
  );
  return { user: userEvent.setup(), ...router };
};

const getHistoryRows = () =>
  within(screen.getByRole("region", { name: "Sessions" }))
    .getAllByRole("listitem")
    .map(({ textContent }) => textContent);

describe("ExerciseProgressPage", () => {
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
      label: "Top weight · best",
      best: "85 kg",
      change: "+10 kg · +14% in 3 months",
      chart:
        "Top weight, Last 3 months: from 72.5 kg to 82.5 kg over 3 sessions, best 85 kg. The sessions are listed below.",
    },
    {
      locale: "lt",
      label: "Didžiausias svoris · geriausias rezultatas",
      best: "85 kg",
      change: "+10 kg · +14 % per 3 mėnesius",
      chart:
        "Didžiausias svoris, Pastarieji 3 mėnesiai: nuo 72,5 kg iki 82,5 kg, 3 treniruotės, geriausias rezultatas 85 kg. Treniruotės išvardytos žemiau.",
    },
  ] as const)(
    "opens on the top weight of the last 3 months in $locale",
    ({ locale, label, best, change, chart }) => {
      renderPage({ locale });

      expect(screen.getByText("Barbell")).toBeVisible();
      const headline = screen.getByText(label).parentElement;
      expect(headline).toHaveTextContent(`${label}${best}${change}`);
      expect(screen.getByRole("img", { name: chart })).toBeInTheDocument();
      expect(screen.queryByText(/50×8/)).not.toBeInTheDocument();
    },
  );

  it("lists the range's sessions, latest first, linked where they open", () => {
    renderPage();

    expect(getHistoryRows()).toEqual([
      "December 18, 82.5×8, 82.5×8, Top set 82.5 kg × 8",
      "November 1, PRPersonal record.85×6, Top set 85 kg × 6",
      "October 1, 72.5×8, 70×8, Top set 72.5 kg × 8",
    ]);
    const links = within(
      screen.getByRole("region", { name: "Sessions" }),
    ).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      `/en/progress/session/${RECORD.sessionId}`,
      `/en/progress/session/${FIRST.sessionId}`,
    ]);
  });

  it("shows the metric and range of the URL everywhere", () => {
    renderPage({ query: "?metric=volume&range=all" });

    expect(
      screen.getByRole("button", { name: "Volume", pressed: true }),
    ).toBeVisible();
    expect(screen.getByText("Volume · best").parentElement).toHaveTextContent(
      "1,320 kg+920 kg · +230% since January 10",
    );
    expect(getHistoryRows()).toEqual([
      "December 18, 82.5×8, 82.5×8, Top set 82.5 kg × 8, 1,320 kg",
      // Volume has no records.
      "November 1, 85×6, Top set 85 kg × 6, 510 kg",
      "October 1, 72.5×8, 70×8, Top set 72.5 kg × 8, 1,140 kg",
      "January 10, 50×8, Top set 50 kg × 8, 400 kg",
    ]);
    expect(screen.queryByText("Personal record")).not.toBeInTheDocument();
  });

  it("switches metric and range by rewriting the URL only", async () => {
    const { user, replace, visit, reload } = renderPage({
      query: "?range=1y",
    });

    await user.click(screen.getByRole("button", { name: "Est. 1RM" }));
    expect(replace).toHaveBeenLastCalledWith({
      url: "/en/progress/exercise/bench?metric=estimated_one_rep_max&range=1y",
      preserveState: true,
      preserveScroll: true,
    });

    const [rangeButton] = screen.getAllByRole("button", {
      name: "Time range: Last year",
    });
    if (rangeButton === undefined) throw new Error("No range button");
    await user.click(rangeButton);
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Last 3 months" }),
    );
    expect(replace).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: "/en/progress/exercise/bench" }),
    );
    expect(visit).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("opens another logged exercise with the same metric and range", async () => {
    const { user, visit } = renderPage({ query: "?metric=volume&range=6m" });

    await user.click(
      screen.getByRole("button", { name: /^Bench press, ?Change exercise$/ }),
    );
    expect(screen.getAllByRole("option")).toHaveLength(2);
    await user.click(screen.getByRole("option", { name: "Pull-up" }));

    expect(visit).toHaveBeenCalledWith(
      "/en/progress/exercise/pull-up?metric=volume&range=6m",
    );
  });

  it("shows a bodyweight exercise in reps, whatever metric the URL asks", () => {
    renderPage({
      query: "?metric=volume",
      attempts: [
        createExerciseAttempt({
          sets: "0×12 0×8",
          sessionDate: "2026-12-01T12:00:00Z",
        }),
        createExerciseAttempt({
          sets: "0×11",
          sessionDate: "2026-12-08T12:00:00Z",
        }),
      ],
    });

    expect(
      within(screen.getByRole("group", { name: "Metric" }))
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual(["Most reps", "Total reps"]);
    expect(
      screen.getByText("Most reps · best").parentElement,
    ).toHaveTextContent("12 reps-1 rep · -8% in 3 months");
    expect(getHistoryRows()[0]).toBe("December 8, 0×11, Top set 11 reps");
  });

  it("opens the session of the point closest to the press, if it may", () => {
    // jsdom has no layout; the chart draws once its container has a size.
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(328);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(224);
    const { visit } = renderPage();
    const areas = document.querySelectorAll('circle[fill="transparent"]');
    const [firstArea, recordArea, latestArea] = areas;
    if (!firstArea || !recordArea || !latestArea) {
      throw new Error("Expected an area to press per session");
    }
    const getPosition = (area: Element) => ({
      clientX: Number(area.getAttribute("cx")),
      clientY: Number(area.getAttribute("cy")),
    });

    // The areas overlap: the one pressed isn't always the closest.
    fireEvent.click(firstArea, getPosition(recordArea));
    expect(visit).toHaveBeenCalledExactlyOnceWith(
      `/en/progress/session/${RECORD.sessionId}`,
    );

    fireEvent.click(latestArea, getPosition(latestArea));
    expect(visit).toHaveBeenCalledOnce();
  });

  it("asks to log again after a single session, which it still shows", () => {
    renderPage({ attempts: [LATEST] });

    expect(
      screen.getByText("Log this exercise again to see progress."),
    ).toBeVisible();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(
      screen.getByText("Top weight · best").parentElement,
    ).toHaveTextContent(/82\.5 kg$/);
    expect(getHistoryRows()).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: "Show all time" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      name: "no session",
      attempts: [OLD, { ...OLD, sessionId: "other" }],
      query: "",
      message: "No sessions with this exercise in this time range.",
    },
    {
      name: "one session",
      attempts: HISTORY,
      query: "?range=1m",
      message: "Only one session with this exercise in this time range.",
    },
  ])(
    "offers all time when the range has $name",
    async ({ attempts, query, message }) => {
      const { user, replace } = renderPage({ attempts, query });

      expect(screen.getByText(message)).toBeVisible();
      await user.click(screen.getByRole("button", { name: "Show all time" }));
      expect(replace).toHaveBeenCalledWith(
        expect.objectContaining({
          url: "/en/progress/exercise/bench?range=all",
        }),
      );
    },
  );

  it("says what an estimated 1RM needs when sessions have none", () => {
    renderPage({
      query: "?metric=estimated_one_rep_max",
      attempts: ["2026-12-01", "2026-12-08"].map((day) =>
        createExerciseAttempt({
          sets: "20×15",
          sessionDate: `${day}T12:00:00Z`,
        }),
      ),
    });

    expect(
      screen.getByText(
        "Est. 1RM needs a weighted set of 12 reps or fewer in at least two sessions.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Show all time" }),
    ).not.toBeInTheDocument();
    expect(getHistoryRows()[0]).toBe(
      "December 8, 20×15, Top set 20 kg × 15, —",
    );
  });

  it("says so for an exercise never logged, with a way to it", () => {
    renderPage({ attempts: [] });

    expect(
      screen.getByText(/You haven’t logged this exercise yet/),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "View exercise" })).toHaveAttribute(
      "href",
      "/en/exercises/bench",
    );
    expect(
      screen.queryByRole("group", { name: "Metric" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Time range/ }),
    ).not.toBeInTheDocument();
  });

  it("shows 10 more sessions at a time and moves focus to the first", async () => {
    const attempts = Array.from({ length: 13 }, (_attempt, i) =>
      createExerciseAttempt({
        sessionDate: new Date(Date.UTC(2026, 11, i + 1, 12)).toISOString(),
      }),
    );
    const { user } = renderPage({ attempts });
    expect(getHistoryRows()).toHaveLength(10);

    await user.click(screen.getByRole("button", { name: "Show more" }));

    expect(getHistoryRows()).toHaveLength(13);
    expect(document.activeElement).toHaveTextContent("December 3");
    expect(
      screen.queryByRole("button", { name: "Show more" }),
    ).not.toBeInTheDocument();
  });
});
