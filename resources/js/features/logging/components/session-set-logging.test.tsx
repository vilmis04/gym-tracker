import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { Result } from "@/lib/result";
import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { fetchLastAttempts } from "../last-attempt-actions";
import { deleteSet, logSet, logSets, updateSet } from "../set-actions";
import { SessionExerciseList } from "./session-exercise-list";

import type {
  LastAttempt,
  SessionLastAttempts,
  SessionLogEntry,
  SessionLogSet,
} from "../logging.types";
import type { router } from "@inertiajs/react";

// Logging sets in the session page's exercise list (E08-T04); the list
// itself (add, move, remove exercises) is session-exercise-list.test.tsx.

vi.mock("../last-attempt-actions", () => ({ fetchLastAttempts: vi.fn() }));
vi.mock("../set-actions", () => ({
  logSet: vi.fn(),
  logSets: vi.fn(),
  updateSet: vi.fn(),
  deleteSet: vi.fn(),
}));
vi.mock("../session-exercise-actions", () => ({
  addSessionExercise: vi.fn(),
  moveSessionExercise: vi.fn(),
  removeSessionExercise: vi.fn(),
}));
vi.mock(import("@/components/ui/toast"), async (importOriginal) => ({
  ...(await importOriginal()),
  showToast: vi.fn(),
}));
vi.mock("@/features/exercises/components/add-exercise", () => ({
  AddExercise: () => null,
}));

const RUTA = { id: "1", displayName: "Rūta Žemaitė", avatarUrl: null };
const JONAS = { id: "2", displayName: "Jonas Jonaitis", avatarUrl: null };

const PRESS: ExerciseSummary = {
  id: "a1b2c3d4-0000-4000-8000-000000000002",
  name: "Bench press",
  displayName: "Bench press",
  machineId: null,
  machineName: null,
  tags: [],
};

const createSet = (
  id: string,
  userId: string,
  setNumber: number,
  weightKg: string,
  reps: number,
): SessionLogSet => ({
  id,
  userId,
  setNumber,
  weightKg,
  reps,
  recordedBy: userId,
  createdAt: "2026-12-21T12:10:00Z",
  updatedAt: "2026-12-21T12:10:00Z",
});

const RUTA_FIRST = createSet(
  "5e7c0000-0000-4000-8000-000000000001",
  RUTA.id,
  1,
  "80.00",
  8,
);
const RUTA_SECOND = createSet(
  "5e7c0000-0000-4000-8000-000000000002",
  RUTA.id,
  2,
  "82.50",
  8,
);
const JONAS_FIRST = createSet(
  "5e7c0000-0000-4000-8000-000000000003",
  JONAS.id,
  1,
  "60.00",
  10,
);

const createEntry = (
  sets: readonly SessionLogSet[],
  previousBests: SessionLogEntry["previousBests"] = [],
): SessionLogEntry => ({
  id: "e0000000-0000-4000-8000-000000000002",
  position: 1,
  exercise: PRESS,
  addedBy: RUTA.id,
  hasFormerParticipantData: false,
  sets,
  notes: [],
  previousBests,
});

const ENTRY = createEntry([RUTA_FIRST, RUTA_SECOND, JONAS_FIRST]);

type ReloadOptions = Parameters<typeof router.reload>[0];

const renderLog = ({
  entries = [ENTRY],
}: { entries?: readonly SessionLogEntry[] } = {}) => {
  const { reload } = stubInertiaPage({ url: "/en/sessions/x" });
  const user = userEvent.setup();
  const renderList = (nextEntries: readonly SessionLogEntry[]) => (
    <SessionExerciseList
      sessionId="0f8b0c3e-4a2b-4c3d-8e4f-5a6b7c8d9e0f"
      entries={nextEntries}
      participants={[RUTA, JONAS]}
      canEdit
      onUnsavedChange={vi.fn()}
    />
  );
  const view = renderWithIntl(renderList(entries), { locale: "en" });
  // The last partial reload lands with these props.
  const finishReload = (loggedExercises: readonly SessionLogEntry[]) => {
    const options: ReloadOptions = reload.mock.lastCall?.[0];
    act(() => {
      view.rerender(renderList(loggedExercises));
      options?.onSuccess?.(createPage({ props: { loggedExercises } }));
    });
  };
  return { user, reload, finishReload };
};

const openCard = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: /^Bench press/ }));

const getSetRows = (name: string) =>
  within(screen.getByRole("list", { name: `Sets: ${name}` }))
    .getAllByRole("listitem")
    .map((row) => row.textContent);

const showDesktopLayout = () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    ...matchMedia(query),
    matches: query === "(min-width: 1024px)",
  }));
};

// A request that answers when the test says so.
const deferResult = <T,>() => {
  let resolve: (result: Result<T>) => void = () => {};
  const promise = new Promise<Result<T>>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
};

const SAVED = { ok: true as const, data: RUTA_FIRST };

// Rūta last time: 60×8 · 60×8 · 57,5×7 (with a note); Jonas: never.
const RUTA_LAST_TIME: LastAttempt = {
  sessionId: "5e550000-0000-4000-8000-000000000009",
  sessionDate: "2026-12-14T08:00:00Z",
  sets: [
    { setNumber: 1, weightKg: "60.00", reps: 8 },
    { setNumber: 2, weightKg: "60.00", reps: 8 },
    { setNumber: 3, weightKg: "57.50", reps: 7 },
  ],
  note: "Seat 4",
};

const answerLastAttempts = ({
  canOpenSession = true,
}: { canOpenSession?: boolean } = {}) => {
  const answer: SessionLastAttempts[] = [
    {
      exerciseId: PRESS.id,
      participants: [
        { userId: RUTA.id, lastAttempt: RUTA_LAST_TIME, canOpenSession },
        { userId: JONAS.id, lastAttempt: null, canOpenSession: false },
      ],
    },
  ];
  vi.mocked(fetchLastAttempts).mockResolvedValue({ ok: true, data: answer });
};

beforeEach(() => {
  vi.stubGlobal("navigator", { ...navigator, vibrate: vi.fn() });
  // No history unless a test answers some.
  vi.mocked(fetchLastAttempts).mockResolvedValue({ ok: true, data: [] });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Set logging", () => {
  it("shows the signed-in user's own result on the collapsed card", () => {
    renderLog();

    expect(
      screen.getByRole("button", { name: /^Bench press/ }),
    ).toHaveTextContent("Bench press 2 × 8 · 82.5 kg");
  });

  it("logs a set like the previous one with one tap, at once", async () => {
    const answer = deferResult<SessionLogSet>();
    vi.mocked(logSet).mockReturnValue(answer.promise);
    const { user, reload, finishReload } = renderLog();
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Add set 3" }));

    expect(logSet).toHaveBeenCalledWith({
      sessionExerciseId: ENTRY.id,
      setId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      participantId: RUTA.id,
      values: { weightKg: "82.50", reps: 8 },
    });
    expect(navigator.vibrate).toHaveBeenCalled();
    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
      "382.5 kg × 8",
    ]);
    expect(
      screen.getByRole("button", { name: "Edit set 3: 82.5 kg × 8 Saving…" }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Add set 4" })).toBeVisible();
    expect(screen.getByText("Set 3 added: 82.5 kg × 8")).toBeInTheDocument();

    // Saved: the set stays until the reload brings it, then shows once.
    await act(async () => answer.resolve(SAVED));
    expect(reload).toHaveBeenCalledWith(
      expect.objectContaining({ only: ["loggedExercises"] }),
    );
    const setId = vi.mocked(logSet).mock.calls[0]?.[0].setId ?? "";
    expect(getSetRows(RUTA.displayName)).toHaveLength(3);
    finishReload([
      createEntry([...ENTRY.sets, createSet(setId, RUTA.id, 3, "82.50", 8)]),
    ]);
    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
      "382.5 kg × 8",
    ]);
  });

  it("changes the weight and adds in two taps", async () => {
    vi.mocked(logSet).mockResolvedValue(SAVED);
    const { user } = renderLog();
    await openCard(user);

    await user.click(
      screen.getByRole("button", { name: "Increase by 2.5 kg" }),
    );
    await user.click(screen.getByRole("button", { name: "Add set 3" }));

    expect(logSet).toHaveBeenCalledWith(
      expect.objectContaining({ values: { weightKg: "85.00", reps: 8 } }),
    );
  });

  it("asks for a weight when there is none yet", async () => {
    const { user } = renderLog({ entries: [createEntry([])] });
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Add set 1" }));

    expect(logSet).not.toHaveBeenCalled();
    const weightField = screen.getByRole("spinbutton", { name: "Weight, kg" });
    expect(weightField).toHaveFocus();
    expect(weightField).toHaveAccessibleDescription(
      "Enter the weight (0 for bodyweight).",
    );
  });

  it("switches participant without reloading and logs for them", async () => {
    vi.mocked(logSet).mockResolvedValue(SAVED);
    const { user, reload } = renderLog();
    await openCard(user);
    const switcher = screen.getByRole("group", { name: "Logging for" });
    expect(
      within(switcher).getByRole("button", { name: "Rūta Žemaitė" }),
    ).toHaveAttribute("aria-pressed", "true");

    await user.click(
      within(switcher).getByRole("button", { name: "Jonas Jonaitis" }),
    );

    expect(reload).not.toHaveBeenCalled();
    expect(screen.getByText("1 × 10 · 60 kg")).toBeVisible();
    expect(getSetRows(JONAS.displayName)).toEqual(["160 kg × 10"]);
    expect(screen.getByRole("spinbutton", { name: "Weight, kg" })).toHaveValue(
      "60",
    );
    await user.click(screen.getByRole("button", { name: "Add set 2" }));
    expect(logSet).toHaveBeenCalledWith(
      expect.objectContaining({
        participantId: JONAS.id,
        values: { weightKg: "60.00", reps: 10 },
      }),
    );
  });

  it("keeps a set that couldn't be saved, with Retry sending the same set", async () => {
    vi.mocked(logSet)
      .mockResolvedValueOnce({ ok: false, error: "UNKNOWN" })
      .mockResolvedValueOnce(SAVED);
    const { user, reload } = renderLog();
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Add set 3" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "Couldn’t save the set. Tap Retry to try again.",
      ),
    );
    expect(getSetRows(RUTA.displayName).at(2)).toBe(
      "33. 82.5 kg × 8Not saved.Retry",
    );
    expect(reload).not.toHaveBeenCalled();
    // Not logged: it doesn't count in the summary.
    await user.click(screen.getByRole("button", { name: /^Bench press/ }));
    expect(
      screen.getByRole("button", { name: /^Bench press/ }),
    ).toHaveTextContent("2 × 8 · 82.5 kg");
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Retry set 3" }));

    const [first, second] = vi.mocked(logSet).mock.calls;
    expect(second?.[0]).toEqual(first?.[0]);
    await waitFor(() =>
      expect(reload).toHaveBeenCalledWith(
        expect.objectContaining({ only: ["loggedExercises"] }),
      ),
    );
    expect(getSetRows(RUTA.displayName).at(2)).toBe("382.5 kg × 8");
    // Retry went away; its set keeps the focus.
    expect(
      screen.getByRole("button", { name: /^Edit set 3: 82.5 kg × 8/ }),
    ).toHaveFocus();
  });

  it("moves focus to the next set, then to Add set, as sets are deleted", async () => {
    vi.mocked(deleteSet).mockResolvedValue({ ok: true, data: undefined });
    const { user } = renderLog();
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Delete set 1" }));
    expect(
      screen.getByRole("button", { name: "Edit set 1: 82.5 kg × 8" }),
    ).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Delete set 1" }));
    expect(screen.getByRole("button", { name: /^Add set/ })).toHaveFocus();
  });

  it("discards a set that couldn't be saved", async () => {
    vi.mocked(logSet).mockResolvedValue({ ok: false, error: "UNKNOWN" });
    const { user } = renderLog();
    await openCard(user);
    await user.click(screen.getByRole("button", { name: "Add set 3" }));

    await user.click(
      await screen.findByRole("button", { name: "Discard set 3" }),
    );

    expect(getSetRows(RUTA.displayName)).toHaveLength(2);
  });

  it("edits a set inline", async () => {
    vi.mocked(updateSet).mockResolvedValue(SAVED);
    const { user, reload } = renderLog();
    await openCard(user);

    await user.click(
      screen.getByRole("button", { name: "Edit set 1: 80 kg × 8" }),
    );
    const form = screen.getByRole("form", { name: "Edit set 1: 80 kg × 8" });
    expect(
      within(form).getByRole("spinbutton", { name: "Weight, kg" }),
    ).toHaveFocus();
    await user.click(
      within(form).getByRole("button", { name: "Increase by 1" }),
    );
    await user.click(within(form).getByRole("button", { name: "Save" }));

    expect(updateSet).toHaveBeenCalledWith({
      setId: RUTA_FIRST.id,
      values: { weightKg: "80.00", reps: 9 },
    });
    expect(getSetRows(RUTA.displayName).at(0)).toBe("180 kg × 9");
    expect(
      screen.getByRole("button", { name: "Edit set 1: 80 kg × 9" }),
    ).toHaveFocus();
    await waitFor(() => expect(reload).toHaveBeenCalled());
  });

  it("deletes a set at once and puts it back when that fails", async () => {
    vi.mocked(deleteSet).mockResolvedValue({ ok: false, error: "UNKNOWN" });
    const { user } = renderLog();
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Delete set 1" }));

    expect(deleteSet).toHaveBeenCalledWith({ setId: RUTA_FIRST.id });
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("Couldn’t delete the set.", {
        action: { label: "Retry", onClick: expect.any(Function) },
      }),
    );
    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
    ]);

    vi.mocked(deleteSet).mockResolvedValue({ ok: true, data: undefined });
    act(() => vi.mocked(showToast).mock.lastCall?.[1]?.action?.onClick());
    expect(getSetRows(RUTA.displayName)).toEqual(["182.5 kg × 8"]);
  });

  it("says so and reloads the page when the session got locked", async () => {
    vi.mocked(logSet).mockResolvedValue({ ok: false, error: "LOCKED" });
    const { user, reload } = renderLog();
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Add set 3" }));

    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith(
        "This session is locked for editing.",
      ),
    );
    expect(reload).toHaveBeenCalledWith();
    expect(getSetRows(RUTA.displayName)).toHaveLength(2);
  });

  it("logs in any participant's column from 1024 px", async () => {
    showDesktopLayout();
    vi.mocked(logSet).mockResolvedValue(SAVED);
    const { user } = renderLog();

    const jonasColumn = screen.getByRole("form", {
      name: "Add set for Jonas Jonaitis",
    });
    expect(
      screen.getByRole("form", { name: "Add set for Rūta Žemaitė" }),
    ).toBeVisible();
    expect(screen.queryByRole("group", { name: "Logging for" })).toBeNull();
    await user.click(
      within(jonasColumn).getByRole("button", { name: "Add set 2" }),
    );

    expect(logSet).toHaveBeenCalledWith(
      expect.objectContaining({ participantId: JONAS.id }),
    );
    expect(getSetRows(JONAS.displayName)).toHaveLength(2);
    expect(
      within(screen.getByRole("navigation", { name: "Exercises" })).getByRole(
        "button",
        { name: /^Bench press/ },
      ),
    ).toHaveTextContent("Bench press 2 × 8");
  });
});

describe("Live sync", () => {
  it("shows a set this device is still saving once when another member's change reloads it", async () => {
    const pending = deferResult<SessionLogSet>();
    vi.mocked(logSet).mockReturnValueOnce(pending.promise);
    const { user, finishReload } = renderLog();
    await openCard(user);
    await user.click(screen.getByRole("button", { name: "Add set 3" }));
    const setId = vi.mocked(logSet).mock.calls[0]?.[0].setId ?? "";

    // Jonas logged a set: the reload holds this device's set already.
    const ownSet = createSet(setId, RUTA.id, 3, "82.50", 8);
    finishReload([
      createEntry([
        RUTA_FIRST,
        RUTA_SECOND,
        ownSet,
        JONAS_FIRST,
        createSet(
          "5e7c0000-0000-4000-8000-000000000004",
          JONAS.id,
          2,
          "60.00",
          10,
        ),
      ]),
    ]);

    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
      "382.5 kg × 8",
    ]);
    pending.resolve({ ok: true, data: ownSet });
    await waitFor(() =>
      expect(getSetRows(RUTA.displayName)).toEqual([
        "180 kg × 8",
        "282.5 kg × 8",
        "382.5 kg × 8",
      ]),
    );
  });

  it("shows who logged a set for someone else", async () => {
    const { user } = renderLog({
      entries: [
        createEntry([
          RUTA_FIRST,
          { ...JONAS_FIRST, recordedBy: RUTA.id },
          {
            ...createSet(
              "5e7c0000-0000-4000-8000-000000000004",
              JONAS.id,
              2,
              "60.00",
              10,
            ),
            recordedBy: JONAS.id,
          },
          {
            ...createSet(
              "5e7c0000-0000-4000-8000-000000000005",
              JONAS.id,
              3,
              "60.00",
              10,
            ),
            // Typed by someone who deleted their account since.
            recordedBy: null,
          },
        ]),
      ],
    });
    await openCard(user);
    expect(getSetRows(RUTA.displayName)).toEqual(["180 kg × 8"]);

    await user.click(screen.getByRole("button", { name: /Jonas Jonaitis/ }));

    expect(getSetRows(JONAS.displayName)).toEqual([
      "160 kg × 10Logged by Rūta Žemaitė.",
      "260 kg × 10",
      "360 kg × 10Logged by Deleted user.",
    ]);
  });

  it("sends sets that couldn't be saved again once the browser is back online", async () => {
    vi.mocked(logSet)
      .mockResolvedValueOnce({ ok: false, error: "UNKNOWN" })
      .mockResolvedValueOnce(SAVED);
    const { user, reload } = renderLog();
    await openCard(user);
    await user.click(screen.getByRole("button", { name: "Add set 3" }));
    await screen.findByRole("button", { name: "Retry set 3" });

    act(() => window.dispatchEvent(new Event("online")));

    const [first, second] = vi.mocked(logSet).mock.calls;
    expect(second?.[0]).toEqual(first?.[0]);
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(
      screen.queryByRole("button", { name: "Retry set 3" }),
    ).not.toBeInTheDocument();
  });
});

describe("Last attempt", () => {
  const RUTA_FIRST_ONLY = createEntry([RUTA_FIRST]);

  it("shows last time and pre-fills set 2 with last time's set 2", async () => {
    answerLastAttempts();
    const { user } = renderLog({ entries: [RUTA_FIRST_ONLY] });
    // Prefetched with the page: opening the card asks for nothing.
    await waitFor(() => expect(fetchLastAttempts).toHaveBeenCalledTimes(1));
    await openCard(user);

    expect(fetchLastAttempts).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Last time").closest("summary")).toHaveTextContent(
      "Last time 60×8 · 60×8 · 57.5×7",
    );
    expect(screen.getByRole("spinbutton", { name: "Weight, kg" })).toHaveValue(
      "60",
    );
    expect(screen.getByRole("spinbutton", { name: "Reps" })).toHaveValue("8");
  });

  it("repeats this session's set 3 for set 4 when last time had 3 sets", async () => {
    answerLastAttempts();
    const third = createSet(
      "5e7c0000-0000-4000-8000-000000000004",
      RUTA.id,
      3,
      "85.00",
      6,
    );
    const { user } = renderLog({
      entries: [createEntry([RUTA_FIRST, RUTA_SECOND, third])],
    });
    await openCard(user);

    expect(screen.getByRole("button", { name: "Add set 4" })).toBeVisible();
    expect(screen.getByRole("spinbutton", { name: "Weight, kg" })).toHaveValue(
      "85",
    );
    expect(screen.getByRole("spinbutton", { name: "Reps" })).toHaveValue("6");
  });

  it("says First time and leaves the weight empty without history", async () => {
    answerLastAttempts();
    const { user } = renderLog({ entries: [RUTA_FIRST_ONLY] });
    await openCard(user);

    await user.click(screen.getByRole("button", { name: "Jonas Jonaitis" }));

    expect(await screen.findByText("First time")).toBeVisible();
    expect(screen.getByRole("spinbutton", { name: "Weight, kg" })).toHaveValue(
      "",
    );
    expect(screen.getByRole("spinbutton", { name: "Reps" })).toHaveValue("10");
  });

  it("shows last time's note, then the date and a link to that session", async () => {
    answerLastAttempts();
    const { user } = renderLog({ entries: [RUTA_FIRST_ONLY] });
    await openCard(user);

    const summary = (await screen.findByText("Last time")).closest("summary");
    expect(summary).toHaveTextContent("Last time 60×8 · 60×8 · 57.5×7");
    expect(summary).toHaveTextContent("Last note Seat 4");
    expect(screen.getByText("Last note")).toBeVisible();
    await user.click(screen.getByText("Last time"));

    expect(screen.getByText("Done on December 14")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Open that session" }),
    ).toHaveAttribute("href", `/en/sessions/${RUTA_LAST_TIME.sessionId}`);
  });

  it("has no link to a session the reader wasn't in", async () => {
    answerLastAttempts({ canOpenSession: false });
    const { user } = renderLog({ entries: [RUTA_FIRST_ONLY] });
    await openCard(user);

    await user.click(await screen.findByText("Last time"));

    expect(screen.getByText("Done on December 14")).toBeVisible();
    expect(
      screen.queryByRole("link", { name: "Open that session" }),
    ).toBeNull();
  });

  it("falls back to this session's sets when the last attempts can't load", async () => {
    vi.mocked(fetchLastAttempts).mockResolvedValue({
      ok: false,
      error: "UNKNOWN",
    });
    const { user } = renderLog({ entries: [RUTA_FIRST_ONLY] });
    await openCard(user);

    await waitFor(() => expect(fetchLastAttempts).toHaveBeenCalled());
    expect(screen.queryByText("Last time")).toBeNull();
    expect(screen.queryByText("First time")).toBeNull();
    expect(screen.getByRole("spinbutton", { name: "Weight, kg" })).toHaveValue(
      "80",
    );
  });

  it("copies all of last time's sets at once, in order, editable once saved", async () => {
    answerLastAttempts();
    const answer = deferResult<SessionLogSet[]>();
    vi.mocked(logSets).mockReturnValue(answer.promise);
    const { user, reload, finishReload } = renderLog({
      entries: [createEntry([JONAS_FIRST])],
    });
    await openCard(user);
    await screen.findByText("Last time");

    await user.click(
      screen.getByRole("button", { name: "Actions for Bench press" }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: "Copy last time: Rūta Žemaitė",
      }),
    );

    const values = [
      { weightKg: "60.00", reps: 8 },
      { weightKg: "60.00", reps: 8 },
      { weightKg: "57.50", reps: 7 },
    ];
    expect(logSets).toHaveBeenCalledWith({
      sessionExerciseId: ENTRY.id,
      participantId: RUTA.id,
      sets: values.map((setValues) => ({
        setId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        values: setValues,
      })),
    });
    expect(showToast).toHaveBeenCalledWith("3 sets copied from last time.");
    expect(getSetRows(RUTA.displayName)).toEqual([
      "160 kg × 8",
      "260 kg × 8",
      "357.5 kg × 7",
    ]);

    const setIds =
      vi.mocked(logSets).mock.calls[0]?.[0].sets.map(({ setId }) => setId) ??
      [];
    await act(async () =>
      answer.resolve({
        ok: true,
        data: setIds.map((setId, index) =>
          createSet(
            setId,
            RUTA.id,
            index + 1,
            values[index]?.weightKg ?? "",
            8,
          ),
        ),
      }),
    );
    expect(reload).toHaveBeenCalledTimes(1);
    finishReload([
      createEntry([
        JONAS_FIRST,
        ...setIds.map((setId, index) =>
          createSet(
            setId,
            RUTA.id,
            index + 1,
            values[index]?.weightKg ?? "",
            values[index]?.reps ?? 0,
          ),
        ),
      ]),
    ]);
    // Started: no more Copy all; the copies edit like any set.
    expect(
      screen.getByRole("button", { name: "Edit set 3: 57.5 kg × 7" }),
    ).not.toHaveAttribute("aria-disabled");
    await user.click(
      screen.getByRole("button", { name: "Actions for Bench press" }),
    );
    expect(
      screen.queryByRole("menuitem", { name: /^Copy last time/ }),
    ).toBeNull();
  });

  it("retries the copied sets that couldn't be saved together, in order", async () => {
    answerLastAttempts();
    vi.mocked(logSets)
      .mockResolvedValueOnce({ ok: false, error: "UNKNOWN" })
      .mockResolvedValueOnce({ ok: true, data: [] });
    const { user } = renderLog({ entries: [createEntry([])] });
    await openCard(user);
    await screen.findByText("Last time");
    await user.click(
      screen.getByRole("button", { name: "Actions for Bench press" }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: "Copy last time: Rūta Žemaitė",
      }),
    );
    await screen.findByRole("button", { name: "Retry set 2" });

    await user.click(screen.getByRole("button", { name: "Discard set 2" }));
    await user.click(screen.getByRole("button", { name: "Retry set 2" }));

    const [first, second] = vi.mocked(logSets).mock.calls;
    expect(second?.[0].sets).toEqual([first?.[0].sets[0], first?.[0].sets[2]]);
  });

  it("shows last time in every desktop column", async () => {
    showDesktopLayout();
    answerLastAttempts();
    renderLog({ entries: [RUTA_FIRST_ONLY] });

    expect(await screen.findByText("Last time")).toBeVisible();
    expect(screen.getByText("First time")).toBeVisible();
    const rutaColumn = screen.getByRole("form", {
      name: "Add set for Rūta Žemaitė",
    });
    expect(
      within(rutaColumn).getByRole("spinbutton", { name: "Weight, kg" }),
    ).toHaveValue("60");
  });
});

describe("Personal records", () => {
  // Rūta's best before this session: 82,5 kg × 8 (an estimated one-rep max
  // of 104,5 kg).
  const RUTA_BEST = {
    userId: RUTA.id,
    heaviestWeightKg: "82.50",
    bestEstimatedOneRepMaxKg: "104.50",
    mostBodyweightReps: null,
  };

  it("marks a heavier weight than ever at once and toasts once it is saved", async () => {
    const answer = deferResult<SessionLogSet>();
    vi.mocked(logSet).mockReturnValue(answer.promise);
    const entry = createEntry([RUTA_FIRST, RUTA_SECOND], [RUTA_BEST]);
    const { user, finishReload } = renderLog({ entries: [entry] });
    await openCard(user);
    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
    ]);

    await user.click(
      screen.getByRole("button", { name: "Increase by 2.5 kg" }),
    );
    await user.click(screen.getByRole("button", { name: "Add set 3" }));

    expect(getSetRows(RUTA.displayName).at(2)).toBe("385 kg × 8PR");
    expect(
      screen.getByRole("button", {
        name: "Edit set 3: 85 kg × 8 Saving… Personal record.",
      }),
    ).toBeInTheDocument();
    expect(showToast).not.toHaveBeenCalled();

    await act(async () => answer.resolve(SAVED));
    expect(showToast).toHaveBeenCalledExactlyOnceWith(
      "New personal record: 85 kg",
    );

    // The reload, and the next one another member's change brings, keep
    // the chip without another toast.
    const setId = vi.mocked(logSet).mock.calls[0]?.[0].setId ?? "";
    const saved = createEntry(
      [...entry.sets, createSet(setId, RUTA.id, 3, "85.00", 8)],
      [RUTA_BEST],
    );
    finishReload([saved]);
    finishReload([saved]);
    expect(getSetRows(RUTA.displayName).at(2)).toBe("385 kg × 8PR");
    expect(showToast).toHaveBeenCalledOnce();
  });

  it("marks only the first set that beats the record, and takes the chip away once edited down", async () => {
    vi.mocked(updateSet).mockResolvedValue(SAVED);
    const heavier = createSet(
      "5e7c0000-0000-4000-8000-000000000004",
      RUTA.id,
      3,
      "85.00",
      8,
    );
    const again = createSet(
      "5e7c0000-0000-4000-8000-000000000005",
      RUTA.id,
      4,
      "85.00",
      8,
    );
    const { user } = renderLog({
      entries: [
        createEntry([RUTA_FIRST, RUTA_SECOND, heavier, again], [RUTA_BEST]),
      ],
    });
    await openCard(user);
    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
      "385 kg × 8PR",
      "485 kg × 8",
    ]);

    await user.click(
      screen.getByRole("button", {
        name: "Edit set 3: 85 kg × 8 Personal record.",
      }),
    );
    const form = screen.getByRole("form", { name: "Edit set 3: 85 kg × 8" });
    await user.click(
      within(form).getByRole("button", { name: "Decrease by 2.5 kg" }),
    );
    await user.click(
      within(form).getByRole("button", { name: "Decrease by 2.5 kg" }),
    );
    await user.click(within(form).getByRole("button", { name: "Save" }));

    // 80 kg now: the next 85 kg is the record.
    expect(getSetRows(RUTA.displayName)).toEqual([
      "180 kg × 8",
      "282.5 kg × 8",
      "380 kg × 8",
      "485 kg × 8PR",
    ]);
    await waitFor(() => expect(updateSet).toHaveBeenCalled());
    expect(showToast).not.toHaveBeenCalled();
  });

  it("counts a better estimated one-rep max", async () => {
    vi.mocked(logSet).mockResolvedValue(SAVED);
    const { user } = renderLog({
      entries: [createEntry([RUTA_FIRST], [RUTA_BEST])],
    });
    await openCard(user);

    // 80 kg × 10: an estimated 106,67 kg.
    await user.click(screen.getByRole("button", { name: "Increase by 1" }));
    await user.click(screen.getByRole("button", { name: "Increase by 1" }));
    await user.click(screen.getByRole("button", { name: "Add set 2" }));

    expect(getSetRows(RUTA.displayName).at(1)).toBe("280 kg × 10PR");
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("New personal record: 80 kg × 10"),
    );
  });

  it("uses the most reps for bodyweight sets", async () => {
    vi.mocked(logSet).mockResolvedValue(SAVED);
    const pushUp = createSet(
      "5e7c0000-0000-4000-8000-000000000006",
      RUTA.id,
      1,
      "0.00",
      12,
    );
    const { user } = renderLog({
      entries: [
        createEntry(
          [pushUp],
          [
            {
              userId: RUTA.id,
              heaviestWeightKg: "0.00",
              bestEstimatedOneRepMaxKg: null,
              mostBodyweightReps: 12,
            },
          ],
        ),
      ],
    });
    await openCard(user);
    expect(getSetRows(RUTA.displayName)).toEqual(["10 kg × 12"]);

    await user.click(screen.getByRole("button", { name: "Increase by 1" }));
    await user.click(screen.getByRole("button", { name: "Add set 2" }));

    expect(getSetRows(RUTA.displayName).at(1)).toBe("20 kg × 13PR");
    await waitFor(() =>
      expect(showToast).toHaveBeenCalledWith("New personal record: 13 reps"),
    );
  });

  it("never marks the first time at an exercise", async () => {
    vi.mocked(logSet).mockResolvedValue(SAVED);
    const { user, reload } = renderLog({
      entries: [createEntry([RUTA_FIRST])],
    });
    await openCard(user);

    await user.click(
      screen.getByRole("button", { name: "Increase by 2.5 kg" }),
    );
    await user.click(screen.getByRole("button", { name: "Add set 2" }));

    expect(getSetRows(RUTA.displayName).at(1)).toBe("282.5 kg × 8");
    await waitFor(() => expect(reload).toHaveBeenCalled());
    expect(showToast).not.toHaveBeenCalled();
  });

  it("shows another member's record without a toast", () => {
    showDesktopLayout();
    renderLog({
      entries: [
        createEntry(
          [
            RUTA_FIRST,
            createSet(
              "5e7c0000-0000-4000-8000-000000000007",
              JONAS.id,
              1,
              "100.00",
              5,
            ),
          ],
          [
            {
              userId: JONAS.id,
              heaviestWeightKg: "97.50",
              bestEstimatedOneRepMaxKg: "113.75",
              mostBodyweightReps: null,
            },
          ],
        ),
      ],
    });

    expect(getSetRows(JONAS.displayName)).toEqual(["1100 kg × 5PR"]);
    expect(getSetRows(RUTA.displayName)).toEqual(["180 kg × 8"]);
    expect(showToast).not.toHaveBeenCalled();
  });
});
