import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showToast } from "@/components/ui/toast";
import type { ExerciseSummary } from "@/features/exercises/exercises.types";
import type { Result } from "@/lib/result";
import { createPage, stubInertiaPage } from "@tests/helpers/inertia-page";
import { renderWithIntl } from "@tests/helpers/render-with-intl";

import { deleteSet, logSet, updateSet } from "../set-actions";
import { SessionExerciseList } from "./session-exercise-list";

import type { SessionLogEntry, SessionLogSet } from "../logging.types";
import type { router } from "@inertiajs/react";

// Logging sets in the session page's exercise list (E08-T04); the list
// itself (add, move, remove exercises) is session-exercise-list.test.tsx.

vi.mock("../set-actions", () => ({
  logSet: vi.fn(),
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

const createEntry = (sets: readonly SessionLogSet[]): SessionLogEntry => ({
  id: "e0000000-0000-4000-8000-000000000002",
  position: 1,
  exercise: PRESS,
  addedBy: RUTA.id,
  hasFormerParticipantData: false,
  sets,
  notes: [],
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

beforeEach(() => {
  vi.stubGlobal("navigator", { ...navigator, vibrate: vi.fn() });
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
    expect(
      screen.getByRole("spinbutton", { name: "Weight, kg" }),
    ).toHaveAccessibleDescription("Enter the weight (0 for bodyweight).");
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
