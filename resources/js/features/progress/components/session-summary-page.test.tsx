import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { SessionDetails } from "@/features/sessions/sessions.types";
import type { Locale } from "@/lib/i18n/i18n.types";
import SessionSummaryPage from "@/pages/SessionSummary";
import { stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";
import { createTestUser } from "@tests/helpers/test-user";

import type {
  ExerciseAttempt,
  MetricsChange,
  SessionSummary,
  SessionSummaryExercise,
} from "../progress.types";

const NOW = new Date("2026-12-22T12:42:00Z");

const SESSION: SessionDetails = {
  id: "0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f",
  title: "Push day",
  scheduledAt: "2026-12-15T12:00:00Z",
  startedAt: "2026-12-15T12:00:00Z",
  completedAt: "2026-12-15T13:05:00Z",
  status: "completed",
  location: null,
  deletedParticipantCount: 0,
  participants: [
    {
      user: { id: "1", displayName: "Jonas", avatarUrl: null },
      role: "owner",
      inviteStatus: "accepted",
      respondedAt: null,
    },
    {
      user: { id: "2", displayName: "Rūta", avatarUrl: null },
      role: "participant",
      inviteStatus: "accepted",
      respondedAt: null,
    },
    {
      user: { id: "3", displayName: "Ona", avatarUrl: null },
      role: "participant",
      inviteStatus: "invited",
      respondedAt: null,
    },
  ],
};

const createExercise = (id: string, name: string): ExerciseSummary => ({
  id,
  name,
  displayName: name,
  machineId: null,
  machineName: null,
  tags: [],
});

const PREVIOUS: ExerciseAttempt = {
  sessionId: "5e550000-0000-4000-8000-000000000001",
  sessionDate: "2026-12-08T12:00:00Z",
  sets: [{ weightKg: "60.00", reps: 8 }],
  setCount: 1,
  totalReps: 8,
  maxReps: 8,
  volumeKg: "480.00",
  topSet: { weightKg: "60.00", reps: 8 },
  bestEstimatedOneRepMaxKg: "76.00",
  isBodyweight: false,
  records: [],
  canOpenSession: true,
};

const NO_CHANGE: MetricsChange = {
  topSetWeightKg: "0.00",
  topSetReps: 0,
  bestEstimatedOneRepMaxKg: null,
  volumeKg: "0.00",
  totalReps: 0,
  maxReps: 0,
};

const BENCH: SessionSummaryExercise = {
  ...PREVIOUS,
  sessionId: SESSION.id,
  sessionExerciseId: "e0000000-0000-4000-8000-000000000001",
  exercise: createExercise(
    "c0000000-0000-4000-8000-000000000001",
    "Bench press",
  ),
  sets: [
    { weightKg: "62.50", reps: 8 },
    { weightKg: "57.50", reps: 7 },
  ],
  topSet: { weightKg: "62.50", reps: 8 },
  volumeKg: "902.50",
  records: ["weight", "estimated_one_rep_max"],
  note: "Seat 4",
  previousAttempt: PREVIOUS,
  change: { ...NO_CHANGE, topSetWeightKg: "2.50" },
};

const PULL_UP: SessionSummaryExercise = {
  ...PREVIOUS,
  sessionId: SESSION.id,
  sessionExerciseId: "e0000000-0000-4000-8000-000000000002",
  exercise: createExercise("c0000000-0000-4000-8000-000000000002", "Pull-up"),
  sets: [
    { weightKg: "0.00", reps: 10 },
    { weightKg: "0.00", reps: 9 },
  ],
  topSet: { weightKg: "0.00", reps: 10 },
  totalReps: 19,
  maxReps: 10,
  volumeKg: "0.00",
  isBodyweight: true,
  note: null,
  previousAttempt: { ...PREVIOUS, canOpenSession: false },
  change: { ...NO_CHANGE, topSetReps: -1, maxReps: -1 },
};

const SUMMARY: SessionSummary = {
  userId: "1",
  startedAt: SESSION.startedAt,
  completedAt: SESSION.completedAt,
  totals: {
    exerciseCount: 2,
    setCount: 4,
    totalReps: 34,
    volumeKg: "902.50",
    recordCount: 1,
  },
  exercises: [BENCH, PULL_UP],
};

const renderPage = ({
  session = SESSION,
  summary = SUMMARY,
  locale = "en",
}: {
  session?: SessionDetails;
  summary?: SessionSummary;
  locale?: Locale;
} = {}) => {
  const router = stubInertiaPage({
    url: `/${locale}/progress/session/${session.id}`,
    user: createTestUser({ id: "1" }),
  });
  renderWithIntl(<SessionSummaryPage session={session} summary={summary} />, {
    locale,
  });
  return { user: userEvent.setup(), ...router };
};

const renderExercise = (exercise: SessionSummaryExercise) => {
  renderPage({ summary: { ...SUMMARY, exercises: [exercise] } });
  return getExerciseItem(exercise);
};

const getExerciseItem = ({ exercise }: SessionSummaryExercise) => {
  const item = screen
    .getAllByRole("listitem")
    .find(({ textContent }) => textContent.startsWith(exercise.displayName));
  if (item === undefined) throw new Error(`No ${exercise.displayName} listed`);
  return item;
};

/** What a description list says about `term`. */
const getValue = (container: HTMLElement, term: string) =>
  within(container).getByText(term, { selector: "dt" }).nextElementSibling;

describe("SessionSummaryPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    {
      locale: "en",
      details: "Summary · December 15",
      totals: {
        Duration: "1 h 5 min",
        Volume: "902.5 kg",
        Exercises: "2",
        Sets: "4",
        PRs: "1",
      },
      openSession: "Open session",
    },
    {
      locale: "lt",
      details: "Santrauka · gruodžio 15 d.",
      totals: {
        Trukmė: "1 val. 5 min.",
        Apimtis: "902,5 kg",
        Pratimai: "2",
        Serijos: "4",
        PR: "1",
      },
      openSession: "Atidaryti treniruotę",
    },
  ] as const)(
    "shows the totals under the session's title in $locale",
    ({ locale, details, totals, openSession }) => {
      renderPage({ locale });

      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "Push day",
      );
      expect(screen.getByText(details)).toBeVisible();
      const totalsList = screen.getByRole("region", {
        name: /^(Totals|Iš viso)$/,
      });
      for (const [label, value] of Object.entries(totals)) {
        expect(getValue(totalsList, label)).toHaveTextContent(value);
      }
      expect(screen.getByRole("link", { name: openSession })).toHaveAttribute(
        "href",
        `/${locale}/sessions/${SESSION.id}`,
      );
    },
  );

  it("shows each exercise's sets, top set, volume, change, PR and note", () => {
    renderPage();
    const bench = getExerciseItem(BENCH);

    expect(
      within(bench).getByRole("heading", {
        name: /^Bench press, ?Personal record\.$/,
      }),
    ).toBeVisible();
    expect(
      within(bench).getByRole("link", { name: /^Bench press/ }),
    ).toHaveAttribute("href", `/en/progress/exercise/${BENCH.exercise.id}`);
    expect(getValue(bench, "Top set")).toHaveTextContent("62.5 kg × 8");
    expect(
      within(bench).getByText("Up 2.5 kg from last time"),
    ).toBeInTheDocument();
    expect(getValue(bench, "Sets")).toHaveTextContent("62.5×8 · 57.5×7");
    expect(getValue(bench, "Volume")).toHaveTextContent("902.5 kg");
    expect(getValue(bench, "Last time")).toHaveTextContent("60×8");
    expect(getValue(bench, "Note")).toHaveTextContent("Seat 4");
    expect(
      within(bench).getByRole("link", {
        name: /^December 8, ?Open that session$/,
      }),
    ).toHaveAttribute("href", `/en/sessions/${PREVIOUS.sessionId}`);
  });

  it("counts reps for a bodyweight exercise, and links no session the reader wasn't in", () => {
    const pullUp = renderExercise(PULL_UP);

    expect(getValue(pullUp, "Top set")).toHaveTextContent("10 reps");
    expect(
      within(pullUp).getByText("Down 1 rep from last time"),
    ).toBeInTheDocument();
    expect(getValue(pullUp, "Total reps")).toHaveTextContent("19");
    expect(within(pullUp).queryByText("Volume")).not.toBeInTheDocument();
    expect(within(pullUp).getByText("December 8")).toBeVisible();
    expect(within(pullUp).getAllByRole("link")).toHaveLength(1);
  });

  it.each([
    {
      name: "less weight, whatever the reps",
      change: { topSetWeightKg: "-5.00", topSetReps: 4 },
      text: "Down 5 kg from last time",
    },
    {
      name: "more reps at the same weight",
      change: { topSetWeightKg: "0.00", topSetReps: 2 },
      text: "Up 2 reps from last time",
    },
    {
      name: "the same top set",
      change: { topSetWeightKg: "0.00", topSetReps: 0 },
      text: "Same as last time",
    },
  ])("says so in words for $name", ({ change, text }) => {
    const bench = renderExercise({
      ...BENCH,
      change: { ...NO_CHANGE, ...change },
    });

    expect(within(bench).getByText(text)).toBeInTheDocument();
  });

  it("says First time without an earlier attempt", () => {
    const bench = renderExercise({
      ...BENCH,
      records: [],
      previousAttempt: null,
      change: null,
    });

    expect(getValue(bench, "Top set")).toHaveTextContent("First time");
    expect(within(bench).queryByText("Last time")).not.toBeInTheDocument();
    expect(within(bench).queryByText("PR")).not.toBeInTheDocument();
  });

  it("switches participant through the URL, only between those who joined", async () => {
    const { user, visit } = renderPage();
    const switcher = screen.getByRole("group", { name: "Whose summary" });

    expect(
      within(switcher)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([
      expect.stringMatching(/Jonas$/),
      expect.stringMatching(/Rūta$/),
    ]);
    const own = within(switcher).getByRole("button", { name: "Jonas" });
    expect(own).toHaveAttribute("aria-pressed", "true");
    await user.click(own);
    expect(visit).not.toHaveBeenCalled();

    await user.click(within(switcher).getByRole("button", { name: "Rūta" }));
    expect(visit).toHaveBeenCalledWith(
      `/en/progress/session/${SESSION.id}?participant=2`,
      { preserveScroll: true, preserveState: true },
    );
  });

  it.each([
    { userId: "1", text: "You haven’t logged any sets in this session." },
    { userId: "2", text: "Rūta hasn’t logged any sets in this session." },
  ])("says when participant $userId has no sets", ({ userId, text }) => {
    renderPage({
      session: { ...SESSION, status: "planned", startedAt: null },
      summary: {
        ...SUMMARY,
        userId,
        startedAt: null,
        completedAt: null,
        exercises: [],
      },
    });

    expect(screen.getByText(text)).toBeVisible();
    expect(screen.getByText("Summary · Planned · December 15")).toBeVisible();
    expect(screen.queryByText("Duration")).not.toBeInTheDocument();
  });

  it.each([
    { status: "active", duration: "42 min" },
    { status: "cancelled", duration: "—" },
  ] as const)(
    "shows $duration for a session that is $status",
    ({ status, duration }) => {
      const startedAt = "2026-12-22T12:00:00Z";
      renderPage({
        session: { ...SESSION, status, startedAt, completedAt: null },
        summary: { ...SUMMARY, startedAt, completedAt: null },
      });

      expect(screen.getByText("Duration").nextElementSibling).toHaveTextContent(
        duration,
      );
    },
  );
});
